// Ejecutar con node servicios/generar.cjs al cambiar los datos o la navegación.
const fs = require("node:fs");
const path = require("node:path");
const pages = [require("./chillers.json"), require("./secadores.json")];
const home = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8")
  .replaceAll('src="assets/', 'src="/assets/')
  .replaceAll('href="assets/', 'href="/assets/')
  .replace('href="site.webmanifest"', 'href="/site.webmanifest"')
  .replace('href="styles.css', 'href="/styles.css')
  .replace('src="app.js', 'src="/app.js');
const header = home.slice(0, home.indexOf("<main>")).trimEnd();
const footer = home.slice(home.indexOf("<footer"));
const whatsapp = footer.match(/https:\/\/wa\.me\/\d+/)[0];

function photo([name, height, alt], priority = false, caption = "") {
  const src = "/assets/services/" + name;
  return `<figure>
      <img src="${src}-920.webp" width="920" height="${height}" alt="${alt}"
        srcset="${src}-480.webp 480w, ${src}-920.webp 920w"
        sizes="(max-width: 740px) 90vw, (max-width: 1150px) 38vw, 440px"
        ${priority ? 'fetchpriority="high"' : 'loading="lazy"'}>
      ${caption ? `<figcaption>${caption}</figcaption>` : ""}
    </figure>`;
}

for (const data of pages) {
  const other = pages.find(page => page !== data);
  const url = "https://ceitsa.mx/servicios/" + data.slug + "/";
  const contact = whatsapp + "?text=" + encodeURIComponent(data.message);
  const button = `<a class="btn primary" href="${contact}" target="_blank" rel="noopener">${data.button}</a>`;
  const signals = `<section class="symptoms">
      <h2>${data.signals}</h2>
      <ul>${data.items.map(item => `<li>${item}</li>`).join("\n        ")}</ul>
    </section>`;
  const top = header.replace('lang="es"', 'lang="es-MX"')
    .replace(/<title>.*<\/title>/, `<title>${data.title}</title>
  <link rel="canonical" href="${url}">`)
    .replace(/<meta name="description".*>/, `<meta name="description" content="${data.description}">`)
    .replace("</head>", '  <link rel="stylesheet" href="/servicios/smc.css">\n</head>');
  const html = `${top}
  <main class="smc">
    <div class="smc-intro">
      <div class="smc-row">
        <div>
          <a class="eyebrow" href="/#servicios">Servicios</a>
          <h1>${data.heading}</h1>
          <p>${data.intro}</p>
          ${button}
        </div>
        ${data.hero ? photo(data.hero, true) : signals}
      </div>
    </div>
    ${data.hero ? signals : ""}
    <section class="smc-guide">
      <h2>${data.guide.heading}</h2>
      <p>${data.guide.intro}</p>
      <dl>
        ${Object.entries(data.guide.readings).map(([label, text]) => `<div>
          <dt>${label}</dt>
          <dd>${text}</dd>
        </div>`).join("\n        ")}
      </dl>
      <p>${data.guide.note}</p>
      <a href="${data.guide.url}" target="_blank" rel="noopener">${data.guide.source}</a>
    </section>
    <section class="smc-row preventive">
      <div>
        <h2>${data.preventive}</h2>
        ${Object.entries(data.steps).map(([label, text]) => `<p><strong>${label}.</strong> ${text}</p>`).join("\n        ")}
      </div>
      ${data.inspection ? photo(data.inspection) : ""}
    </section>
    <div class="smc-row corrective">
      <section>
        <h2>${data.corrective}</h2>
        <p>${data.body}</p>
      </section>
      ${data.repair ? photo(data.repair, false, data.caption) : ""}
      <section class="smc-faq">
        <h2>Preguntas frecuentes</h2>
        ${Object.entries(data.faq).map(([question, answer]) => `<details>
          <summary>${question}</summary>
          <p>${answer}</p>
        </details>`).join("\n        ")}
      </section>
    </div>
    <section class="smc-quote">
      <h2>${data.quote}</h2>
      <p>${data.instructions}</p>
      ${button}
      <a class="related" href="/servicios/${other.slug}/">${other.heading} →</a>
    </section>
  </main>
  ${footer.replace(whatsapp, contact)}`;
  const dir = path.join(__dirname, data.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), html.replace(/[ \t]+$/gm, ""));
}
