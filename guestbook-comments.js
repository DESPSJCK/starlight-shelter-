/* Public GitHub comments; no tokens or visitor credentials are handled here. */
(function () {
  'use strict';
  const THREAD = 'https://github.com/DESPSJCK/starlight-shelter-/issues/1';
  const API = 'https://api.github.com/repos/DESPSJCK/starlight-shelter-/issues/1';
  const PAGE_SIZE = 30;
  const copy = {
    ko: {write:'GitHub에서 글 남기기 ↗',refresh:'새로고침',more:'이전 글 더 보기',help:'글쓰기는 GitHub에서 열립니다. 로그인 후 댓글을 남기고 돌아오면 목록이 갱신됩니다. 글은 모든 방문자에게 공개됩니다.',loading:'방명록을 불러오는 중…',empty:'아직 남겨진 글이 없어요. 첫 인사를 남겨주세요!',loaded:'방문자 글 {count}개 · 최신순',error:'방명록을 불러오지 못했어요. 새로고침하거나 위 GitHub 링크에서 글을 확인해 주세요.',limited:'잠시 조회가 많아 목록을 불러올 수 없어요. 조금 뒤 다시 시도하거나 위 GitHub 링크를 이용해 주세요.',read:'원문 · 답글 ↗',unknown:'방문자'},
    en: {write:'Leave a message on GitHub ↗',refresh:'Refresh',more:'Older messages',help:'Writing opens GitHub. Sign in, leave a comment, and return here to refresh the list. Messages are public.',loading:'Loading guestbook…',empty:'No messages yet. Leave the first greeting!',loaded:'{count} visitor messages · newest first',error:'Could not load messages. Retry or use the GitHub link above.',limited:'Too many requests right now. Try again later or open the GitHub link above.',read:'Original · Reply ↗',unknown:'Visitor'},
    ja: {write:'GitHubでメッセージを書く ↗',refresh:'更新',more:'以前のメッセージ',help:'GitHubでログインしてコメントを書けます。このページに戻ると一覧が更新されます。メッセージは公開されます。',loading:'読み込み中…',empty:'まだメッセージがありません。最初の挨拶をどうぞ！',loaded:'{count}件のメッセージ · 新しい順',error:'読み込めませんでした。再試行するか、上のGitHubリンクをご利用ください。',limited:'アクセスが集中しています。後で再試行するか、GitHubでご覧ください。',read:'原文・返信 ↗',unknown:'訪問者'},
    zh: {write:'在 GitHub 留言 ↗',refresh:'刷新',more:'更早的留言',help:'将在 GitHub 打开留言页面。登录后发表评论，返回此页即可刷新列表。留言将公开显示。',loading:'正在加载留言…',empty:'还没有留言。来留下第一声问候吧！',loaded:'{count} 条留言 · 最新优先',error:'无法加载留言。请刷新或使用上方的 GitHub 链接。',limited:'请求过多。请稍后重试或使用上方的 GitHub 链接。',read:'原文 · 回复 ↗',unknown:'访客'}
  };
  const text = copy[typeof LANG === 'string' ? LANG : 'ko'] || copy.ko;
  const el = id => document.getElementById(id);
  const list = el('guestbook-messages'), status = el('guestbook-status');
  const refresh = el('guestbook-refresh'), more = el('guestbook-more');
  el('guestbook-write').textContent = text.write;
  el('guestbook-help').textContent = text.help;
  refresh.textContent = text.refresh;
  more.textContent = text.more;
  let busy = false, nextPage = 0, lastAttempt = 0;
  const seen = new Set();

  async function request(url, signal) {
    const response = await fetch(url, {signal, credentials:'omit', cache:'no-store', headers:{Accept:'application/vnd.github+json'}});
    if (!response.ok) {
      const error = new Error('Guestbook request failed');
      error.limited = response.status === 403 || response.status === 429;
      throw error;
    }
    return response.json();
  }
  function node(tag, className, value) {
    const result = document.createElement(tag);
    if (className) result.className = className;
    if (value !== undefined) result.textContent = value;
    return result;
  }
  function render(comment) {
    const card = node('article','gb-card');
    const header = node('div','gb-card-header');
    header.append(node('span','gb-card-name',comment.user?.login || text.unknown));
    const date = new Date(comment.created_at);
    if (!Number.isNaN(date.getTime())) {
      const time = node('time','gb-card-date',date.toLocaleString(typeof LANG==='string'?LANG:'ko'));
      time.dateTime = date.toISOString();
      header.append(time);
    }
    card.append(header, node('p','gb-card-msg',comment.body || ''));
    const link = node('a','tbtn',text.read);
    // Construct the destination from a validated numeric ID, never from comment text.
    link.href = THREAD + '#issuecomment-' + comment.id;
    link.target = '_blank'; link.rel = 'noopener noreferrer';
    card.append(link);
    return card;
  }
  async function load(reset = true) {
    if (busy || (!reset && nextPage < 1)) return;
    busy = true; lastAttempt = Date.now();
    refresh.disabled = more.disabled = true;
    list.setAttribute('aria-busy','true');
    status.textContent = text.loading;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      let page = nextPage;
      if (reset) {
        const issue = await request(API, controller.signal);
        if (!Number.isSafeInteger(issue.comments) || issue.comments < 0) throw new Error('Invalid count');
        page = Math.max(1, Math.ceil(issue.comments / PAGE_SIZE));
      }
      const comments = await request(API + '/comments?per_page=' + PAGE_SIZE + '&page=' + page, controller.signal);
      if (!Array.isArray(comments)) throw new Error('Invalid comments');
      const valid = comments.filter(c => c && Number.isSafeInteger(c.id) && c.id > 0 && typeof c.body === 'string');
      if (reset) {list.replaceChildren(); seen.clear();}
      valid.reverse().forEach(comment => {
        if (!seen.has(comment.id)) {list.append(render(comment)); seen.add(comment.id);}
      });
      nextPage = page - 1;
      more.hidden = nextPage < 1;
      status.textContent = seen.size ? text.loaded.replace('{count}',seen.size) : text.empty;
    } catch (error) {
      // Keep previously loaded messages and the direct writing link usable.
      status.textContent = error.limited ? text.limited : text.error;
    } finally {
      clearTimeout(timer); busy = false;
      refresh.disabled = more.disabled = false;
      list.setAttribute('aria-busy','false');
    }
  }
  refresh.addEventListener('click',() => load(true));
  more.addEventListener('click',() => load(false));
  window.addEventListener('focus',() => {if (Date.now()-lastAttempt > 5000) load(true);});
  load(true);
})();
