const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json; charset=utf-8" }
});
const slug = /^[A-Za-z0-9_.-]{1,60}$/;
const sports = new Set(["soccer", "basketball", "hockey", "baseball", "tennis"]);
const permitted = /^(?:(?:site\/v2|v2)\/sports\/(?:soccer(?:\/[A-Za-z0-9_.-]{1,60})?|basketball\/[A-Za-z0-9_.-]{1,60}|hockey\/[A-Za-z0-9_.-]{1,60}|baseball\/[A-Za-z0-9_.-]{1,60}|tennis\/(?:atp|wta)|cricket\/8048|football\/(?:nfl|college-football))\/(?:scoreboard|standings|summary|leaders|news|teams\/[A-Za-z0-9_.-]{1,60}\/schedule)|site\/v2\/sports\/cricket\/scorepanel|common\/v3\/sports\/soccer\/[A-Za-z0-9_.-]{1,60}\/statistics\/byathlete)$/;
async function upstream(url, options = {}) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error("Provider returned " + response.status);
  return response.json();
}
async function leagues(url) {
  const sport = url.searchParams.get("sport") || "soccer";
  if (!sports.has(sport)) return json({message:"Unsupported sport"}, 400);
  const ids = new Set();
  let page = 1, total = 1;
  while (page <= total && page <= 20) {
    const data = await upstream("https://sports.core.api.espn.com/v2/sports/" + sport + "/leagues?limit=500&page=" + page,
      {cf:{cacheEverything:true, cacheTtl:21600}});
    total = Math.max(1, Number(data.pageCount) || 1);
    for (const item of data.items || []) {
      const id = String(item.$ref || "").split("/").pop().split("?")[0];
      if (slug.test(id)) ids.add(id);
    }
    page++;
  }
  return json({available:true, provider:"ESPN", sport, leagues:[...ids].sort(), count:ids.size});
}
async function espn(url) {
  const path = url.searchParams.get("path") || "";
  if (!permitted.test(path)) return json({message:"Invalid ESPN feed path."}, 400);
  const params = new URLSearchParams();
  for (const key of ["dates","limit","event","category","sort"]) {
    const value = url.searchParams.get(key);
    if (value) params.set(key, value);
  }
  if (params.has("dates") && !/^\d{6,8}(?:-\d{6,8})?$/.test(params.get("dates")))
    return json({message:"Invalid date."}, 400);
  if (params.has("limit")) {
    const n = Number(params.get("limit"));
    if (!Number.isInteger(n) || n < 1) return json({message:"Invalid limit."}, 400);
    params.set("limit", String(Math.min(n, 500)));
  }
  const host = path.startsWith("common/v3/") ? "https://site.web.api.espn.com/apis/" : "https://site.api.espn.com/apis/";
  const target = host + path + (params.size ? "?" + params.toString() : "");
  const data = await upstream(target, {cf:{cacheEverything:true, cacheTtl:path.endsWith("/standings") || path.endsWith("/news") ? 300 : 45}});
  return json(data);
}
async function worldFootball(url, env) {
  if (!env.API_FOOTBALL_KEY) return json({enabled:false, events:[]});
  const date = url.searchParams.get("date") || "";
  const timezone = url.searchParams.get("timezone") || "UTC";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^[A-Za-z0-9_+\/-]{1,80}$/.test(timezone))
    return json({message:"Invalid date or timezone."}, 400);
  const params = new URLSearchParams({date, timezone});
  const data = await upstream("https://v3.football.api-sports.io/fixtures?" + params, {
    headers:{"x-apisports-key":env.API_FOOTBALL_KEY}
  });
  if (data.errors && Object.keys(data.errors).length) return json({enabled:true, available:false, events:[]});
  return json({enabled:true, available:true, events:data.response || []});
}
async function youtube(url, env) {
  if (!env.YOUTUBE_API_KEY) return json({configured:false, message:"YouTube search is not configured."}, 503);
  const home = (url.searchParams.get("home") || "").slice(0,80);
  const away = (url.searchParams.get("away") || "").slice(0,80);
  const league = (url.searchParams.get("league") || "").slice(0,80);
  if (!home || !away) return json({message:"Match teams are required."}, 400);
  const params = new URLSearchParams({part:"snippet", q:home+" vs "+away+" "+league+" football", type:"video",
    eventType:"live", videoEmbeddable:"true", maxResults:"25", key:env.YOUTUBE_API_KEY});
  const data = await upstream("https://www.googleapis.com/youtube/v3/search?" + params);
  return json({videos:(data.items || []).filter(x=>x.id?.videoId).map(x=>({
    id:x.id.videoId, title:x.snippet?.title || "Live video", channelTitle:x.snippet?.channelTitle || "", channelId:x.snippet?.channelId || ""
  }))});
}
export async function onRequest(context) {
  const {request, env} = context;
  const url = new URL(request.url);
  if (request.method !== "GET") return json({message:"This endpoint is not available."}, 405);
  try {
    switch (url.pathname) {
      case "/api/espn/leagues": return await leagues(url);
      case "/api/espn": return await espn(url);
      case "/api/world-football": return await worldFootball(url, env);
      case "/api/youtube/live-search": return await youtube(url, env);
      case "/api/betslips/health": return json({available:true, storage:"browser", ocr:"browser"});
      default: return json({message:"Endpoint not found."}, 404);
    }
  } catch (_) {
    return json({message:"The sports provider is temporarily unavailable. Please try again."}, 502);
  }
}
