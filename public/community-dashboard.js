// Community feed controls. Posts and room messages remain in this browser.
function renderCommunity() {
  const feed = $('#communityPosts'), chat = $('#chatMessages');
  if (!feed || !chat) return;
  const nameField = $('#communityName'), name = communityName || 'Football fan';
  nameField.value = communityName;
  $('#communityComposerAvatar').textContent = (nameField.value.trim() || 'F').slice(0,1).toUpperCase();
  document.querySelectorAll('.community-tab').forEach(button => {
    const active = button.dataset.communityTab === communityTab;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  });
  $('#communityFeedPane').style.display = communityTab === 'feed' ? 'block' : 'none';
  $('#communityChatPane').style.display = communityTab === 'chat' ? 'block' : 'none';
  document.querySelectorAll('.room-chip').forEach(button => {
    const active = button.dataset.room === currentRoom;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  });
  $('#chatRoomName').textContent = `${currentRoom} chat`;

  const query = ($('#communityPostSearch')?.value || '').trim().toLowerCase();
  const topic = $('#communityTopicFilter')?.value || '';
  const sort = $('#communitySort')?.value || 'newest';
  const matches = communityPosts.filter(post =>
    (!topic || post.topic === topic) &&
    (!query || `${post.title} ${post.body} ${post.author} ${post.topic}`.toLowerCase().includes(query))
  );
  matches.sort((a,b) => sort === 'popular'
    ? (b.likes || 0) - (a.likes || 0) || b.created - a.created
    : b.created - a.created
  );
  $('#communityPostCount').textContent = matches.length === communityPosts.length
    ? `${communityPosts.length} ${communityPosts.length === 1 ? 'post' : 'posts'}`
    : `${matches.length} of ${communityPosts.length} posts`;
  feed.innerHTML = matches.length ? matches.map(post => {
    const replies = Array.isArray(post.replies) ? post.replies : [];
    return `<article class="community-post">
      <div class="post-meta"><div class="community-avatar">${esc((post.author || 'F').slice(0,1).toUpperCase())}</div>
        <strong>${esc(post.author || 'Football fan')}</strong>
        <time datetime="${new Date(post.created).toISOString()}">${new Date(post.created).toLocaleString([], {dateStyle:'medium',timeStyle:'short'})}</time>
        <span class="post-topic">${esc(post.topic || 'General football')}</span></div>
      <h3>${esc(post.title)}</h3><p>${esc(post.body)}</p>
      <div class="post-actions"><button type="button" class="post-action ${post.liked?'liked':''}" data-like-post="${esc(post.id)}" aria-pressed="${Boolean(post.liked)}">${post.liked?'♥':'♡'} <span>${post.likes || 0}</span> likes</button>
      <span class="post-reply-count">${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}</span></div>
      <details class="community-replies"><summary>Join the discussion</summary>
        <div class="reply-list">${replies.map(reply => `<div class="reply-item"><strong>${esc(reply.author || 'Football fan')}</strong><span>${esc(reply.text)}</span></div>`).join('')}
          <form class="reply-form" data-reply-form="${esc(post.id)}"><input name="reply" maxlength="300" placeholder="Write a reply…" aria-label="Write a reply" required><button type="submit">Reply</button></form>
        </div></details>
    </article>`;
  }).join('') : `<div class="community-empty"><strong>${query || topic ? 'No discussions found' : 'Start the conversation'}</strong><span>${query || topic ? 'Try a different search or topic.' : 'Share a match take, ask a question, or post an idea for the community.'}</span></div>`;

  const messages = chatMessages.filter(message => message.room === currentRoom).slice(-100);
  $('#chatRoomCount').textContent = `${messages.length} ${messages.length === 1 ? 'message' : 'messages'} in this browser`;
  chat.innerHTML = messages.length ? messages.map(message =>
    `<article class="chat-bubble ${message.author === communityName ? 'mine' : ''}">
      <div class="chat-author">${esc(message.author || 'Football fan')}</div>
      <div class="chat-text">${esc(message.text)}</div>
      <time class="chat-time" datetime="${new Date(message.created).toISOString()}">${new Date(message.created).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</time>
    </article>`
  ).join('') : '<div class="chat-empty"><strong>Room is quiet</strong><span>Say hello to start the conversation.</span></div>';
  chat.scrollTop = chat.scrollHeight;
}

document.addEventListener('input',event => {
  if (event.target.id === 'communityPostSearch' || event.target.id === 'communityName') renderCommunity();
  if (event.target.id === 'postBody') $('#communityCharCount').textContent = `${event.target.value.length} / 1000`;
  if (event.target.id === 'chatInput') $('#chatCharCount').textContent = `${event.target.value.length} / 500`;
});
document.addEventListener('change',event => {
  if (event.target.id === 'communityTopicFilter' || event.target.id === 'communitySort') renderCommunity();
});
