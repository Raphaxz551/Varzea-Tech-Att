/* ===== Várzea Tech — animações da página de entrada (index.html) =====
   Sem bibliotecas. Tudo é feito trocando variáveis CSS:
   --mx/--my  posição do mouse (-1 a 1)       --p  progresso de cada seção com a rolagem (0 a 1)
   --e        progresso de cada peça (data-k)  --sp progresso da página inteira               */
(function () {
  const lp = document.getElementById("lp");
  if (!lp) return;
  const reduzir = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const limite = v => (v < 0 ? 0 : v > 1 ? 1 : v);

  /* faixas de frases */
  const frases = ["Lista perdida no grupo", "Quem pagou?", "Faltou goleiro", "Time desequilibrado", "Ninguém confirma", "Cadê o endereço?"];
  document.querySelectorAll("[data-faixa]").forEach((f, n) => {
    const txt = frases.concat(frases, frases).map(t => `<span>${t} <i>/</i></span>`).join("");
    f.innerHTML = txt;
    if (n === 1) f.setAttribute("aria-hidden", "true");
  });

  /* elementos que aparecem quando entram na tela */
  if (!reduzir) lp.classList.add("anim");
  const revelar = el => el.setAttribute("data-in", "1");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(itens => itens.forEach(i => {
      if (i.isIntersecting) { revelar(i.target); io.unobserve(i.target); }
    }), { threshold: 0.15, rootMargin: "0px 0px -8% 0px" });
    lp.querySelectorAll("[data-rv]").forEach(el => io.observe(el));
  } else lp.querySelectorAll("[data-rv]").forEach(revelar);

  /* seções ligadas à rolagem */
  const secoes = [...lp.querySelectorAll("[data-sc]")].map(el => ({
    el, modo: el.dataset.sc,
    pecas: [...el.querySelectorAll("[data-k]")].map(k => { const [a, b] = k.dataset.k.split(",").map(Number); return { k, a, b }; })
  }));
  const hero = lp.querySelector("[data-hero]");
  const pilhaBaixo = lp.querySelector("[data-stack-bottom]");
  const pilhaCima = lp.querySelector("[data-stack-top]");
  function medir() {
    if (pilhaBaixo) pilhaBaixo.style.top = Math.min(0, window.innerHeight - pilhaBaixo.offsetHeight) + "px";
  }
  medir();
  window.addEventListener("resize", medir);
  window.addEventListener("load", medir);

  /* mouse */
  const alvo = { mx: 0, my: 0, bx: 0, by: 0, noHero: 0 };
  const atual = { mx: 0, my: 0, bx: 0, by: 0, giro: 0 };
  window.addEventListener("pointermove", e => {
    alvo.mx = (e.clientX / window.innerWidth) * 2 - 1;
    alvo.my = (e.clientY / window.innerHeight) * 2 - 1;
    if (hero) {
      const h = hero.getBoundingClientRect();
      const x = e.clientX - h.left, y = e.clientY - h.top;
      alvo.noHero = e.pointerType === "mouse" && x >= 0 && y >= 0 && x <= h.width && y <= h.height ? 1 : 0;
      alvo.bx = x + 26; alvo.by = y + 26;
      lp.style.setProperty("--hx", x + "px");
      lp.style.setProperty("--hy", y + "px");
    }
    const card = e.target.closest && e.target.closest("[data-glow]");
    if (card) {
      const c = card.getBoundingClientRect();
      card.style.setProperty("--gx", (e.clientX - c.left) + "px");
      card.style.setProperty("--gy", (e.clientY - c.top) + "px");
    }
  });

  /* um quadro de animação: suaviza o mouse e recalcula a rolagem */
  function quadro() {
    const vh = window.innerHeight;
    atual.mx += (alvo.mx - atual.mx) * 0.08;
    atual.my += (alvo.my - atual.my) * 0.08;
    const dx = (alvo.bx - atual.bx) * 0.12, dy = (alvo.by - atual.by) * 0.12;
    atual.bx += dx; atual.by += dy; atual.giro += dx * 3.2;
    const s = lp.style;
    s.setProperty("--mx", atual.mx.toFixed(4));
    s.setProperty("--my", atual.my.toFixed(4));
    s.setProperty("--bx", atual.bx.toFixed(1) + "px");
    s.setProperty("--by", atual.by.toFixed(1) + "px");
    s.setProperty("--br", atual.giro.toFixed(1) + "deg");
    s.setProperty("--bo", alvo.noHero);

    const total = document.documentElement.scrollHeight - vh;
    s.setProperty("--sp", limite(window.scrollY / Math.max(1, total)).toFixed(4));

    for (const sec of secoes) {
      const r = sec.el.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) continue;
      let p;
      if (sec.modo === "pin") p = limite(-r.top / Math.max(1, r.height - vh));      /* seção presa na tela */
      else if (sec.modo === "exit") p = limite(-r.top / Math.max(1, r.height));     /* sai pelo topo */
      else if (sec.modo === "enter") p = limite((vh - r.top) / vh);                  /* entra por baixo */
      else p = limite((vh - r.top) / (vh + r.height));                                /* atravessa a tela */
      if (reduzir) p = sec.modo === "exit" ? 0 : 1;
      sec.el.style.setProperty("--p", p.toFixed(4));
      for (const pc of sec.pecas) pc.k.style.setProperty("--e", limite((p - pc.a) / (pc.b - pc.a)).toFixed(4));
    }

    if (pilhaCima && pilhaBaixo) {
      const t = pilhaCima.getBoundingClientRect().top;
      pilhaBaixo.style.setProperty("--cov", limite((vh - t) / vh).toFixed(4));
    }
    requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);

  /* ---------- carrossel de destaques: setas, bolinhas, arrastar e passar sozinho ---------- */
  const car = lp.querySelector("[data-carrossel]");
  if (car) {
    const vp = car.querySelector("[data-viewport]");
    const slides = [...car.querySelectorAll(".dest-slide")];
    const ant = car.querySelector("[data-prev]"), prox = car.querySelector("[data-next]");
    const dotsBox = car.querySelector("[data-dots]");
    const dots = slides.map((_, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-label", `Ir para o destaque ${i + 1}`);
      b.addEventListener("click", () => { ir(i); pausar(); });
      dotsBox.appendChild(b);
      return b;
    });
    const fim = () => vp.scrollWidth - vp.clientWidth;
    const posicao = i => Math.min(fim(), slides[i].offsetLeft - slides[0].offsetLeft); /* o 1º card fica na posição 0 */
    function atual() {
      let melhor = 0, dist = Infinity;
      slides.forEach((s, i) => { const d = Math.abs(posicao(i) - vp.scrollLeft); if (d < dist) { dist = d; melhor = i; } });
      return melhor;
    }
    function ir(i) {
      const n = (i + slides.length) % slides.length;
      vp.scrollTo({ left: posicao(n), behavior: reduzir ? "auto" : "smooth" });
    }
    function atualizar() {
      const a = vp.scrollLeft >= fim() - 2 ? slides.length - 1 : atual(); /* no fim, acende a última bolinha */
      dots.forEach((d, i) => d.setAttribute("aria-current", i === a ? "true" : "false"));
      ant.disabled = vp.scrollLeft <= 2;
      prox.disabled = vp.scrollLeft >= fim() - 2;
    }
    vp.addEventListener("scroll", () => requestAnimationFrame(atualizar), { passive: true });
    window.addEventListener("resize", atualizar);
    ant.addEventListener("click", () => { ir(atual() - 1); pausar(); });
    prox.addEventListener("click", () => { ir(atual() + 1); pausar(); });
    vp.addEventListener("keydown", e => {
      if (e.key === "ArrowRight") { e.preventDefault(); ir(atual() + 1); pausar(); }
      if (e.key === "ArrowLeft") { e.preventDefault(); ir(atual() - 1); pausar(); }
    });

    /* arrastar com o mouse (no celular o dedo já desliza sozinho) */
    let arrasto = null, moveu = false;
    vp.addEventListener("pointerdown", e => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      arrasto = { x: e.clientX, inicio: vp.scrollLeft, idx: atual() }; moveu = false;
      vp.setPointerCapture(e.pointerId);
    });
    vp.addEventListener("pointermove", e => {
      if (!arrasto) return;
      const dx = e.clientX - arrasto.x;
      if (Math.abs(dx) > 4) { moveu = true; vp.classList.add("arrastando"); }
      vp.scrollLeft = arrasto.inicio - dx;
    });
    const soltar = e => {
      if (!arrasto) return;
      const dx = e.clientX - arrasto.x, idx = arrasto.idx;
      arrasto = null;
      vp.classList.remove("arrastando");
      if (moveu) {
        /* arrastou mais de 60px: vai para o card seguinte/anterior; menos que isso: volta */
        ir(Math.abs(dx) > 60 ? Math.max(0, Math.min(slides.length - 1, idx + (dx < 0 ? 1 : -1))) : idx);
        pausar();
      }
    };
    vp.addEventListener("pointerup", soltar);
    vp.addEventListener("pointercancel", soltar);
    vp.addEventListener("click", e => { if (moveu) { e.preventDefault(); e.stopPropagation(); moveu = false; } }, true);

    /* passa sozinho a cada 3,5 s quando está na tela; para enquanto o mouse está em cima */
    let visivel = false, emCima = false, pausadoAte = 0;
    function pausar() { pausadoAte = Date.now() + 8000; }
    car.addEventListener("pointerenter", () => { emCima = true; });
    car.addEventListener("pointerleave", () => { emCima = false; });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(es => es.forEach(e => { visivel = e.isIntersecting; }), { threshold: 0.4 }).observe(vp);
    }
    if (!reduzir) setInterval(() => {
      if (!visivel || emCima || arrasto || Date.now() < pausadoAte) return;
      ir(vp.scrollLeft >= fim() - 2 ? 0 : atual() + 1);
    }, 3500);
    atualizar();
  }
})();
