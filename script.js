/*
  PULSE — front-end conectado a um backend próprio.
  Configure a URL do FastAPI em config.js.
*/
const API_BASE = (window.PULSE_API_BASE || "").replace(/\/$/, "");
const state = { tracks: [], currentIndex: -1, favorites: loadFavorites(), playerReady: false, pendingVideo: null, progressTimer: null };
const $ = (id) => document.getElementById(id);

function loadFavorites() {
  try { return JSON.parse(localStorage.getItem("pulse-favorites") || "[]"); }
  catch { return []; }
}
function saveFavorites() { localStorage.setItem("pulse-favorites", JSON.stringify(state.favorites)); }
function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}
function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 2500);
}
function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}
function isLiked(track) { return state.favorites.some(item => item.id === track.id); }

function trackCard(track, index, collection) {
  const liked = isLiked(track);
  return `<article class="track-card">
    <div class="cover-wrap"><img src="${escapeHTML(track.thumb)}" alt="" loading="lazy">
      <button class="cover-play" data-play="${index}" data-collection="${collection}" aria-label="Reproduzir ${escapeHTML(track.title)}">▶</button>
    </div>
    <div class="track-info"><div><strong title="${escapeHTML(track.title)}">${escapeHTML(track.title)}</strong><small>${escapeHTML(track.artist)}</small></div>
      <button class="like-button ${liked ? "liked" : ""}" data-like="${escapeHTML(track.id)}" aria-label="${liked ? "Remover dos favoritos" : "Curtir"}">${liked ? "♥" : "♡"}</button>
    </div>
  </article>`;
}
function renderGrid(target, tracks, collection) {
  const el = $(target);
  if (!tracks.length) { el.innerHTML = `<div class="empty-state"><p>Nada por aqui ainda.</p></div>`; return; }
  el.innerHTML = tracks.map((track, index) => trackCard(track, index, collection)).join("");
}
async function searchYouTube(query, target = "searchGrid", collection = "search") {
  $(target).innerHTML = `<div class="empty-state"><span class="loader"></span><p>Buscando no YouTube Music…</p></div>`;
  if (!API_BASE || API_BASE.includes("SEU-SERVICO")) {
    showSearchError(query, target, "O servidor ainda não foi configurado. Publique a API no Render e informe a URL em config.js.");
    return;
  }
  try {
    const url = `${API_BASE}/api/search?q=${encodeURIComponent(query)}&limit=15`;
    const response = await fetch(url, { headers: { "Accept": "application/json" } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || `Servidor respondeu ${response.status}`);
    const tracks = (Array.isArray(data.results) ? data.results : []).map(item => ({
      id: item.videoId,
      title: item.title || "Música do YouTube",
      artist: item.artist || "YouTube Music",
      thumb: item.thumbnail || `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
      description: item.description || ""
    })).filter(item => item.id);
    if (collection === "featured") state.featured = tracks;
    if (collection === "search") state.search = tracks;
    renderGrid(target, tracks, collection);
    if (target === "searchGrid") $("searchMeta").textContent = `${tracks.length} resultado(s) para “${query}”`;
    if (!tracks.length) $(target).innerHTML = `<div class="empty-state"><p>Nenhuma música encontrada. Tente outra busca.</p></div>`;
  } catch (error) {
    showSearchError(query, target, error?.message || "Não foi possível acessar o servidor de pesquisa.");
  }
}
function showSearchError(query, target, detail) {
  $(target).innerHTML = `<div class="empty-state">
    <p>Não foi possível carregar a pesquisa dentro do Pulse.<br><small>${escapeHTML(detail)}</small></p>
    <button class="primary-button" type="button" data-external-search="${escapeHTML(query)}">Abrir pesquisa no YouTube ↗</button>
    <small style="display:block;margin-top:10px">Verifique se a API do Pulse está publicada e se a URL em config.js está correta.</small>
  </div>`;
  if (target === "searchGrid") $("searchMeta").textContent = "Pesquisa integrada indisponível; use a alternativa externa.";
}
function showView(name) {
  document.querySelectorAll(".content-view").forEach(view => view.classList.remove("active"));
  $(`${name}View`).classList.add("active");
  document.querySelectorAll(".nav-link").forEach(link => link.classList.toggle("active", link.dataset.view === name));
  if (name === "library") renderGrid("libraryGrid", state.favorites, "library");
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function doSearch(query) {
  if (!query.trim()) return;
  showView("search"); $("searchInput").value = query.trim();
  searchYouTube(query.trim());
}
function toggleFavorite(videoId) {
  const all = [...(state.featured || []), ...(state.search || []), ...(state.favorites || [])];
  const track = all.find(item => item.id === videoId);
  if (!track) return;
  if (isLiked(track)) state.favorites = state.favorites.filter(item => item.id !== videoId);
  else state.favorites.unshift(track);
  saveFavorites();
  if ($("libraryView").classList.contains("active")) renderGrid("libraryGrid", state.favorites, "library");
  if (state.featured) renderGrid("featuredGrid", state.featured, "featured");
  if (state.search) renderGrid("searchGrid", state.search, "search");
  if (state.currentIndex >= 0 && currentTrack()?.id === videoId) updatePlayerLike();
}
function currentTrack() { return state.queue?.[state.currentIndex] || null; }
function playTrack(track, queue) {
  if (!track) return;
  state.queue = queue || [track];
  state.currentIndex = state.queue.findIndex(item => item.id === track.id);
  if (state.currentIndex < 0) { state.queue = [track]; state.currentIndex = 0; }
  const current = currentTrack();
  $("playerTitle").textContent = current.title;
  $("playerArtist").textContent = current.artist;
  $("playerThumb").src = current.thumb;
  $("playerThumb").alt = current.title;
  updatePlayerLike();
  if (state.playerReady) {
    window.pulseYT.loadVideoById(current.id);
    $("playButton").textContent = "Ⅱ";
  } else {
    state.pendingVideo = current.id;
    toast("Carregando player do YouTube…");
  }
}
function updatePlayerLike() {
  const track = currentTrack();
  $("playerLike").textContent = track && isLiked(track) ? "♥" : "♡";
  $("playerLike").classList.toggle("liked", !!track && isLiked(track));
}
function nextTrack(direction = 1) {
  if (!state.queue?.length) return;
  state.currentIndex = (state.currentIndex + direction + state.queue.length) % state.queue.length;
  playTrack(state.queue[state.currentIndex], state.queue);
}
function onPlayerReady() {
  state.playerReady = true;
  if (state.pendingVideo) { window.pulseYT.loadVideoById(state.pendingVideo); state.pendingVideo = null; }
  window.pulseYT.setVolume(Number($("volume").value));
}
function onPlayerStateChange(event) {
  if (event.data === 1) $("playButton").textContent = "Ⅱ";
  else if (event.data === 2 || event.data === 0) $("playButton").textContent = "▶";
  if (event.data === 0) nextTrack(1);
}
function initYouTubePlayer() {
  const tag = document.createElement("script"); tag.src = "https://www.youtube.com/iframe_api";
  document.head.appendChild(tag);
  window.onYouTubeIframeAPIReady = () => {
    window.pulseYT = new YT.Player("youtubePlayer", {
      width: "1", height: "1", videoId: "",
      playerVars: { autoplay: 0, controls: 0, playsinline: 1, rel: 0 },
      events: { onReady: onPlayerReady, onStateChange: onPlayerStateChange,
        onError: () => toast("Este vídeo não pode ser reproduzido neste player.") }
    });
  };
}
function updateProgress() {
  if (!state.playerReady || !window.pulseYT?.getDuration) return;
  try {
    const duration = window.pulseYT.getDuration() || 0, current = window.pulseYT.getCurrentTime() || 0;
    $("progress").value = duration ? current / duration * 100 : 0;
    $("currentTime").textContent = formatTime(current); $("duration").textContent = formatTime(duration);
  } catch {}
}

document.addEventListener("click", event => {
  const externalSearch = event.target.closest("[data-external-search]");
  if (externalSearch) {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(externalSearch.dataset.externalSearch)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  const view = event.target.closest("[data-view]");
  if (view) showView(view.dataset.view);
  const quick = event.target.closest("[data-query]");
  if (quick) doSearch(quick.dataset.query);
  const play = event.target.closest("[data-play]");
  if (play) {
    const collection = play.dataset.collection;
    const queue = collection === "featured" ? state.featured : collection === "search" ? state.search : state.favorites;
    playTrack(queue?.[Number(play.dataset.play)], queue);
  }
  const like = event.target.closest("[data-like]");
  if (like) toggleFavorite(like.dataset.like);
});
$("searchInput").addEventListener("keydown", event => { if (event.key === "Enter") doSearch(event.currentTarget.value); });
$("heroExplore").addEventListener("click", () => { showView("search"); $("searchInput").focus(); });
$("loadFeatured").addEventListener("click", () => searchYouTube("new music mix 2026", "featuredGrid", "featured"));
$("playButton").addEventListener("click", () => {
  if (state.currentIndex < 0) return;
  if (!state.playerReady) return toast("O player ainda está carregando.");
  const playerState = window.pulseYT.getPlayerState();
  if (playerState === 1) window.pulseYT.pauseVideo(); else window.pulseYT.playVideo();
});
$("nextButton").addEventListener("click", () => nextTrack(1));
$("prevButton").addEventListener("click", () => nextTrack(-1));
$("playerLike").addEventListener("click", () => { const track = currentTrack(); if (track) toggleFavorite(track.id); });
$("volume").addEventListener("input", event => { if (state.playerReady) window.pulseYT.setVolume(Number(event.target.value)); });
$("progress").addEventListener("change", event => {
  if (!state.playerReady) return;
  const duration = window.pulseYT.getDuration() || 0;
  window.pulseYT.seekTo(duration * Number(event.target.value) / 100, true);
});
$("settingsButton").addEventListener("click", () => toast("Pulse • Protótipo conectado ao YouTube"));
setInterval(updateProgress, 1000);
initYouTubePlayer();
searchYouTube("popular music 2026", "featuredGrid", "featured");
