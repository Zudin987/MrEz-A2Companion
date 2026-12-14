a2.on("widget", view => {
  if (!view) return;
  document.querySelector(".hud").hidden = false;
  document.getElementById("ping").textContent = view.ping;
  document.getElementById("fps").textContent = view.fps;
  document.getElementById("frames").hidden = !view.captureFps;
  document.getElementById("ping-cell").hidden = view.showPing === false;
});
