/* ==========================================================================
   READER – used by system.html and lore.html
   Reads  content/<section>/chapters.json  and the Markdown files it lists.
   ========================================================================== */
(function () {
  "use strict";
  const A = window.Ambition;

  A.reader = async function (opts) {
    const base = opts.base;                       // e.g. "content/system/"
    const tocEl = document.getElementById("toc");
    const articleEl = document.getElementById("article");
    const headEl = document.getElementById("page-head");
    let data;
    try { data = await A.loadJSON(base + "chapters.json"); }
    catch (e) { articleEl.innerHTML = A.errorBox(e); return; }

    /* page header */
    headEl.innerHTML = `
      ${data.icon ? `<img class="page-icon" src="${data.icon}" alt="">` : ""}
      <div><div class="eyebrow">${A.esc(data.eyebrow || "")}</div><h1>${A.esc(data.title || "")}</h1><p>${A.inline(data.intro || "")}</p></div>`;
    document.title = `Ambition – ${data.title}`;

    /* flatten chapters for paging */
    /* "sections" can be nested: a section may have "sections" of its own (shown indented in the menu) */
    const flat = [];
    const walk = (list, parent) => (list || []).forEach((c) => {
      c.id = c.id || A.slug(c.title);
      flat.push({ ...c, parent });
      walk(c.sections, c);
    });
    walk(data.chapters, null);
    const parents = {};
    const mapParents = (list, parent) => (list || []).forEach((c) => { parents[c.id] = parent; mapParents(c.sections, c); });
    mapParents(data.chapters, null);
    const byId = Object.fromEntries(flat.map((c) => [c.id, c]));
    const cache = {};
    const fetchMd = (c) => (cache[c.id] ||= A.loadText(base + c.file).catch((e) => `> [!rule] Missing file\n> ${e.message}`));

    /* table of contents (any depth) */
    function tocItems(list, depth) {
      return (list || []).map((c) => `
        <li><a ${depth === 0 ? 'class="top" ' : ""}href="#${c.id}" data-id="${c.id}">${A.esc(c.title)}</a>
          ${(c.sections || []).length ? `<ol>${tocItems(c.sections, depth + 1)}</ol>` : ""}
        </li>`).join("");
    }
    tocEl.innerHTML = `
      <div class="search">
        <input type="search" id="toc-search" placeholder="Search ${A.esc(data.title || "")}…" aria-label="Search">
      </div>
      <div class="results hidden" id="toc-results"></div>
      <ol id="toc-list">${tocItems(data.chapters, 0)}</ol>`;

    const toggle = document.getElementById("toc-toggle");
    if (toggle) toggle.addEventListener("click", () => {
      const open = tocEl.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open);
    });

    /* search across all chapters */
    const searchInput = document.getElementById("toc-search");
    const resultsEl = document.getElementById("toc-results");
    const listEl = document.getElementById("toc-list");
    let searchToken = 0;
    searchInput.addEventListener("input", async () => {
      const q = searchInput.value.trim().toLowerCase();
      const token = ++searchToken;
      if (!q) { resultsEl.classList.add("hidden"); listEl.classList.remove("hidden"); return; }
      const texts = await Promise.all(flat.map(fetchMd));
      if (token !== searchToken) return;
      const hits = [];
      flat.forEach((c, i) => {
        const plain = A.frontMatter(texts[i]).body.replace(/[#>*_`|\[\]()!-]/g, " ").replace(/\s+/g, " ");
        const idx = plain.toLowerCase().indexOf(q);
        const inTitle = c.title.toLowerCase().includes(q);
        if (idx >= 0 || inTitle) {
          const snip = idx >= 0 ? "…" + plain.slice(Math.max(0, idx - 30), idx + q.length + 50).trim() + "…" : "";
          hits.push(`<li><a href="#${c.id}" data-id="${c.id}">${A.esc(c.title)}<small>${A.esc(snip)}</small></a></li>`);
        }
      });
      resultsEl.innerHTML = hits.length ? `<ol>${hits.join("")}</ol>` : `<p>No matches.</p>`;
      resultsEl.classList.remove("hidden");
      listEl.classList.add("hidden");
    });

    /* show a chapter */
    async function show(id) {
      const ch = byId[id] || flat[0];
      if (!ch) { articleEl.innerHTML = "<p class='muted'>No chapters yet.</p>"; return; }
      tocEl.querySelectorAll("a[data-id]").forEach((a) => a.setAttribute("aria-current", a.dataset.id === ch.id ? "true" : "false"));
      const raw = await fetchMd(ch);
      const { meta, body } = A.frontMatter(raw);
      const idx = flat.indexOf(ch);
      const prev = flat[idx - 1], next = flat[idx + 1];
      const image = ch.image || meta.image;
      const chain = [];
      for (let p = parents[ch.id]; p; p = parents[p.id]) chain.unshift(p.title);
      const crumbs = [data.title, ...chain].map(A.esc).join(" · ");
      articleEl.innerHTML = `
        ${image ? `<div class="cover"><img src="${image}" alt=""></div>` : ""}
        <div class="crumbs">${crumbs}</div>
        <div class="md">${A.md(body)}</div>
        <nav class="pager">
          ${prev ? `<a class="prev" href="#${prev.id}"><small>← Previous</small>${A.esc(prev.title)}</a>` : ""}
          ${next ? `<a class="next" href="#${next.id}"><small>Next →</small>${A.esc(next.title)}</a>` : ""}
        </nav>`;
      if (A.renderEmbeds) await A.renderEmbeds(articleEl);
      document.title = `${ch.title} – Ambition ${data.title}`;
      tocEl.classList.remove("open");
      if (toggle) toggle.querySelector("span").textContent = ch.title;
    }

    function route() {
      const id = decodeURIComponent(location.hash.slice(1));
      show(id).then(() => {
        const top = document.getElementById("reader-top");
        if (top && window.scrollY > top.offsetTop) window.scrollTo({ top: top.offsetTop - 80, behavior: "smooth" });
      });
    }
    window.addEventListener("hashchange", route);
    route();
  };
})();
