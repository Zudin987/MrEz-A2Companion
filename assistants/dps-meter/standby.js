const StandbyCard = (() => {
  const sample = "assets/standby.webp";
  // Leave room for JSON framing under the widget bridge's 64 KiB message cap.
  const maxWallpaperLength = 48000;
  const cards = new WeakMap();
  const el = MeterRender.el;
  const classes = {11:"Gladiator",12:"Templar",13:"Assassin",14:"Ranger",15:"Sorcerer",16:"Elementalist",17:"Cleric",18:"Chanter",19:"Fighter"};
  const localized = {검성:11,수호성:12,살성:13,궁성:14,마도성:15,정령성:16,치유성:17,호법성:18,권성:19};
  function classLabel(id, name) {
    if (classes[id]) return classes[id];
    if (classes[localized[name]]) return classes[localized[name]];
    const key = MeterLogic.job(name);
    return Object.values(classes).find(v => v.toLowerCase() === key) || "";
  }

  function put(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function stat(label, className = "") {
    const group = el("div", "standby-stat");
    const value = el("dd", className);
    group.append(el("dt", "", label), value);
    return { group, value };
  }

  function create(root) {
    const card = el("section", "standby-card");
    card.setAttribute("aria-label", "Character standby");
    const portrait = el("div", "standby-portrait");
    const wallpaper = el("img", "standby-wallpaper");
    wallpaper.alt = "";
    wallpaper.src = sample;
    wallpaper.addEventListener("error", () => {
      if (wallpaper.getAttribute("src") !== sample) wallpaper.src = sample;
    });
    const identity = el("div", "standby-identity");
    const job = el("p", "standby-job");
    const jobIcon = el("img", "standby-class-icon");
    jobIcon.alt = ""; jobIcon.hidden = true;
    jobIcon.addEventListener("error", () => { jobIcon.hidden = true; });
    const jobLabel = el("span", "");
    job.append(jobIcon, jobLabel);
    const name = el("h2", "standby-name");
    const power = el("strong", "");
    const powerLine = el("p", "standby-power", "Combat Power ");
    powerLine.append(power);
    identity.append(job, name, powerLine);
    portrait.append(wallpaper, identity);
    const settings = MeterRender.action("settings", "Open DPS Meter settings", () => cards.get(root)?.onSettings?.());
    settings.className = "standby-settings";
    settings.hidden = true;
    portrait.append(settings);

    const stats = el("dl", "standby-stats");
    const energy = stat("Odyle Energy", "standby-energy-value");
    const ping = stat("Ping");
    const average = stat("10 min avg ping");
    const basic = el("span", "");
    const cap = el("span", "standby-unit");
    const charged = el("span", "standby-unit standby-charge");
    const track = el("div", "standby-energy-track");
    const fill = el("span", "");
    track.setAttribute("aria-hidden", "true");
    track.append(fill);
    energy.value.append(basic, cap, charged, track);
    stats.append(energy.group, ping.group, average.group);
    card.append(portrait, stats);
    root.append(card);
    const nodes = { wallpaper, jobIcon, jobLabel, settings, name, power, basic, cap, charged, track, fill, ping:ping.value, average:average.value };
    cards.set(root, nodes);
    return nodes;
  }

  function profile(character, telemetry, now = Date.now()) {
    const name = typeof character?.name === "string" ? character.name.trim() : "";
    const energy = character?.odyleEnergy;
    const membership = character?.membershipEnds;
    const samplePing = value => Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
    return {
      name, job:classLabel(character?.classId, character?.class), power:character?.combatPower ?? null,
      basic:energy?.basic ?? null, charged:energy?.charged ?? null,
      cap:Number.isFinite(membership) && membership >= 0 ? (membership > now ? 840 : 560) : null,
      ping:samplePing(telemetry?.ping), averagePing:samplePing(telemetry?.averagePing),
    };
  }

  function render(root, data, prefs, onSettings) {
    MeterRender.applyAppearance(root, prefs);
    const nodes = cards.get(root) || create(root);
    put(nodes.name, data.name || "Your character");
    nodes.name.title = data.name || "";
    const label = classLabel(data.classId, data.job);
    put(nodes.jobLabel, label || "Class unavailable");
    const file = MeterRender.iconFiles[MeterLogic.job(label)];
    const src = file ? "assets/classes/" + file + ".png" : "";
    if ((nodes.jobIcon.getAttribute("src") || "") !== src) {
      nodes.jobIcon.hidden = !file;
      if (file) nodes.jobIcon.src = src; else nodes.jobIcon.removeAttribute("src");
    }
    nodes.onSettings = onSettings;
    nodes.settings.hidden = !onSettings || prefs.lock === true;
    const power = data.power;
    put(nodes.power, Number.isFinite(power) && power > 0
      ? (power >= 1e6 ? (power / 1e6).toFixed(1) + "M" : (power / 1000).toFixed(1) + "K")
      : "—");
    const known = Number.isFinite(data.basic) && data.basic >= 0;
    const hasCap = known && Number.isFinite(data.cap) && data.cap > 0;
    put(nodes.basic, known ? String(data.basic) : "—");
    put(nodes.cap, hasCap ? " / " + data.cap : "");
    put(nodes.charged, Number.isFinite(data.charged) && data.charged > 0 ? " +" + data.charged : "");
    nodes.charged.title = data.charged > 0 ? data.charged + " charged Odyle Energy" : "";
    nodes.track.hidden = !hasCap;
    nodes.fill.style.width = hasCap ? Math.min(100, data.basic * 100 / data.cap) + "%" : "0%";
    put(nodes.ping, Number.isFinite(data.ping) ? data.ping + " ms" : "—");
    put(nodes.average, Number.isFinite(data.averagePing) ? data.averagePing + " ms" : "—");
  }

  function validWallpaper(value) {
    return typeof value === "string" && value.length <= maxWallpaperLength && /^data:image\/(?:webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
  }

  function setWallpaper(root, value) {
    const nodes = cards.get(root);
    if (!nodes) return;
    const src = validWallpaper(value) ? value : sample;
    if (nodes.wallpaper.getAttribute("src") !== src) nodes.wallpaper.src = src;
  }

  async function readWallpaper(file) {
    if (file.size > 12 * 1024 * 1024 || !/^image\/(png|jpeg|webp)$/.test(file.type)) {
      throw new Error("Choose a PNG, JPG, or WebP image up to 12 MB.");
    }
    const src = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("The image could not be read."));
      reader.readAsDataURL(file);
    });
    const image = new Image();
    image.src = src;
    await image.decode().catch(() => { throw new Error("The image could not be decoded."); });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    for (const size of [960, 720, 520, 360, 240]) {
      const scale = Math.min(1, size / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [.82, .63, .45]) {
        const data = canvas.toDataURL("image/webp", quality);
        if (validWallpaper(data)) return data;
      }
    }
    throw new Error("The image could not fit the overlay. Try a smaller image.");
  }

  return { profile, render, validWallpaper, setWallpaper, readWallpaper };
})();
