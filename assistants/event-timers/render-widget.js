const rows = new Map();
const root = document.querySelector(".hud");
const list = document.getElementById("pinned");
const notice = document.getElementById("notice");
a2.on("widget", view => {
  if (!view) return;
  root.hidden = false;
  notice.textContent = view.notice;
  notice.hidden = !view.notice;
  const keys = new Set(view.rows.map(item => item.name));
  for (const [key, row] of rows) {
    if (!keys.has(key)) { row.remove(); rows.delete(key); }
  }
  for (const item of view.rows) {
    let row = rows.get(item.name);
    if (!row) {
      row = document.createElement("div");
      row.className = "hud-row";
      const name = document.createElement("span");
      name.textContent = item.name;
      row.append(name, document.createElement("output"));
      rows.set(item.name, row);
      list.append(row);
    }
    row.lastElementChild.textContent = item.time;
  }
});
