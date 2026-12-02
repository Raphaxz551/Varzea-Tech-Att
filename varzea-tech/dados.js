/* ===== Várzea Tech — camada de dados =====
   O resto do site só conversa com o objeto `db` deste arquivo.
   - Modo NUVEM (Supabase configurado no config.js): tudo fica no banco e aparece em qualquer aparelho.
   - Modo LOCAL (config vazio): os dados ficam no localStorage do navegador, como no protótipo.

   Leituras (db.rachas(), db.user()...) são instantâneas: o site carrega tudo do banco ao abrir a página
   e guarda numa cópia em memória. Escritas (salvar, entrar, cadastrar...) são assíncronas (use await). */

const NUVEM = !!(window.VT_CONFIG && VT_CONFIG.url && VT_CONFIG.chave && window.supabase);
const sb = NUVEM ? supabase.createClient(VT_CONFIG.url.trim(), VT_CONFIG.chave.trim()) : null;

const memoria = { perfis: [], rachas: [], avals: [], sessao: null, recuperacao: false };
const copia = v => JSON.parse(JSON.stringify(v));
const semControle = r => { const { _v, ...resto } = r; return resto; };
const igual = (a, b) => JSON.stringify(semControle(a)) === JSON.stringify(semControle(b));

/* link de "esqueci a senha" aberto pelo e-mail */
if (NUVEM) sb.auth.onAuthStateChange(ev => { if (ev === "PASSWORD_RECOVERY") memoria.recuperacao = true; });

/* ---------- utilidades do modo local ---------- */
const ls = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v))
};
async function hash(s) { // usado só no modo local (no Supabase a senha é protegida pelo próprio servidor)
  if (!crypto.subtle) return "p:" + btoa(s);
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}
function erroAmigavel(e) {
  const m = String(e?.message || e || "");
  if (/Invalid login credentials/i.test(m)) return "Usuário/e-mail/telefone ou senha incorretos.";
  if (/Email not confirmed/i.test(m)) return "Confirme seu e-mail antes de entrar (veja sua caixa de entrada).";
  if (/already registered|already been registered|User already/i.test(m)) return "Esse e-mail já está cadastrado.";
  if (/rate limit|too many/i.test(m)) return "Muitas tentativas seguidas. Espere um pouco e tente de novo.";
  if (/Failed to fetch|NetworkError|network/i.test(m)) return "Sem conexão com o servidor. Confira sua internet.";
  if (/Password should be/i.test(m)) return "A senha não atende aos requisitos.";
  return "Algo deu errado: " + m;
}

/* ---------- conversão entre o banco e o formato usado nas telas ---------- */
const deLinhaRacha = l => ({ ...l.dados, id: Number(l.id), _v: l.versao });
const deLinhaAval = l => ({ ...l.dados, id: l.id });
const dePerfil = p => ({ id: p.id, username: p.username, nome: p.nome, posicao: p.posicao || "", foto: p.foto || "" });

const db = {
  modo: NUVEM ? "nuvem" : "local",

  /* carrega tudo para a memória; chamado uma vez quando a página abre */
  async iniciar() {
    if (!NUVEM) {
      memoria.perfis = ls.get("vt_users", []);
      memoria.rachas = ls.get("vt_rachas", []);
      memoria.avals = ls.get("vt_aval", []);
      const un = localStorage.getItem("vt_session");
      memoria.sessao = un && memoria.perfis.some(u => u.username === un) ? { username: un } : null;
      return;
    }
    const [{ data: s }, perfis, rachas, avals] = await Promise.all([
      sb.auth.getSession(),
      sb.from("perfis").select("id,username,nome,posicao,foto"),
      sb.from("rachas").select("id,dados,versao"),
      sb.from("avaliacoes").select("id,dados")
    ]);
    const erro = perfis.error || rachas.error || avals.error;
    if (erro) throw erro;
    memoria.perfis = perfis.data.map(dePerfil);
    memoria.rachas = rachas.data.map(deLinhaRacha);
    memoria.avals = avals.data.map(deLinhaAval);
    const u = s.session?.user;
    memoria.sessao = u ? { id: u.id, email: u.email, whatsapp: u.user_metadata?.whatsapp || "" } : null;
  },

  /* ---------- leituras (instantâneas) ---------- */
  users: () => copia(memoria.perfis),
  user: un => { const u = memoria.perfis.find(x => x.username === un); return u ? copia(u) : undefined; },
  rachas: () => copia(memoria.rachas),
  racha: id => { const r = memoria.rachas.find(x => x.id === id); return r ? copia(r) : undefined; },
  avals: () => copia(memoria.avals),
  eu() {
    const s = memoria.sessao; if (!s) return null;
    const p = NUVEM ? memoria.perfis.find(x => x.id === s.id) : memoria.perfis.find(x => x.username === s.username);
    if (!p) return null;
    return NUVEM ? { ...copia(p), email: s.email, whatsapp: s.whatsapp } : copia(p);
  },
  /* abriu o link de "esqueci a senha" do e-mail (o Supabase já deixa a pessoa logada por esse link) */
  emRecuperacao: () => memoria.recuperacao || (!!memoria.sessao && new URLSearchParams(location.search).has("recuperar")),

  /* ---------- rachas ---------- */
  /* altera um racha com segurança: busca a versão mais nova no banco, aplica a mudança e salva.
     Se outra pessoa salvou ao mesmo tempo, tenta de novo (assim ninguém apaga a inscrição de ninguém). */
  async alterarRacha(id, mudanca) {
    if (!NUVEM) {
      const r = db.racha(id); if (!r || mudanca(r) === false) return null;
      await db.salvarRacha(r); return r;
    }
    for (let tentativa = 0; tentativa < 4; tentativa++) {
      const { data, error } = await sb.from("rachas").select("id,dados,versao").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const r = deLinhaRacha(data);
      if (mudanca(r) === false) { guardarRacha(r); return null; }
      const { data: salvo, error: e2 } = await sb.from("rachas")
        .update({ dados: semControle(r), versao: data.versao + 1, atualizado_em: new Date().toISOString() })
        .eq("id", id).eq("versao", data.versao).select("id,dados,versao");
      if (e2) throw e2;
      if (salvo && salvo.length) { const novo = deLinhaRacha(salvo[0]); guardarRacha(novo); return novo; }
    }
    throw new Error("Muita gente mexendo neste racha ao mesmo tempo. Tente de novo.");
  },

  /* cria ou substitui um racha inteiro (criar/editar racha) */
  async salvarRacha(r) {
    if (!NUVEM) {
      const l = ls.get("vt_rachas", []), i = l.findIndex(x => x.id === r.id);
      i >= 0 ? l[i] = semControle(r) : l.unshift(semControle(r));
      ls.set("vt_rachas", l); memoria.rachas = l; return r;
    }
    const existe = memoria.rachas.find(x => x.id === r.id);
    if (!existe) {
      const org = memoria.perfis.find(p => p.username === r.org);
      const { data, error } = await sb.from("rachas")
        .upsert({ id: r.id, dados: semControle(r), versao: 0, org_uid: org?.id }, { onConflict: "id", ignoreDuplicates: true })
        .select("id,dados,versao");
      if (error) throw error;
      if (data && data[0]) guardarRacha(deLinhaRacha(data[0]));
      return r;
    }
    const base = { ...r }; // edição: mantém o que os outros mudaram (jogadores etc.) e troca só os campos do formulário
    return db.alterarRacha(r.id, atual => { Object.assign(atual, semControle(base)); });
  },

  /* usado pelas rotinas automáticas (racha semanal, prazos): salva só o que mudou */
  async saveRachas(lista) {
    if (!NUVEM) { ls.set("vt_rachas", lista.map(semControle)); memoria.rachas = ls.get("vt_rachas", []); return; }
    for (const r of lista) {
      const antes = memoria.rachas.find(x => x.id === r.id);
      if (antes && igual(antes, r)) continue;
      try {
        if (!antes) await db.salvarRacha(r);
        else {
          const { data } = await sb.from("rachas")
            .update({ dados: semControle(r), versao: antes._v + 1, atualizado_em: new Date().toISOString() })
            .eq("id", r.id).eq("versao", antes._v).select("id,dados,versao");
          if (data && data[0]) guardarRacha(deLinhaRacha(data[0]));
        }
      } catch (e) { console.warn("Rotina automática não salvou o racha", r.id, e); }
    }
  },

  /* ---------- avaliações ---------- */
  async salvarAval(a) {
    if (!NUVEM) {
      const l = ls.get("vt_aval", []).filter(x => x.id !== a.id); l.push(a);
      ls.set("vt_aval", l); memoria.avals = l; return;
    }
    const { error } = await sb.from("avaliacoes").upsert({ id: a.id, racha_id: a.rachaId, dados: a }, { onConflict: "id" });
    if (error) throw error;
    memoria.avals = memoria.avals.filter(x => x.id !== a.id).concat(copia(a));
  },

  /* ---------- fotos ---------- */
  /* recebe a foto já reduzida (data URL). Na nuvem envia para o Storage e devolve o link público. */
  async subirFoto(dataUrl, pasta) {
    if (!NUVEM) return dataUrl;
    const blob = await (await fetch(dataUrl)).blob();
    const caminho = `${pasta}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const { error } = await sb.storage.from("fotos").upload(caminho, blob, { contentType: "image/jpeg", upsert: false });
    if (error) throw error;
    return sb.storage.from("fotos").getPublicUrl(caminho).data.publicUrl;
  },

  /* ---------- contas ---------- */
  async cadastrar({ username, nome, email, whatsapp, posicao, foto, senha }) {
    if (memoria.perfis.some(u => u.username === username)) throw new Error("Esse nome de usuário já existe.");
    if (!NUVEM) {
      const us = ls.get("vt_users", []);
      if (us.some(u => u.email === email)) throw new Error("Esse e-mail já está cadastrado.");
      us.push({ username, nome, email, whatsapp, posicao, foto, senha: await hash(senha) });
      ls.set("vt_users", us); memoria.perfis = us;
      localStorage.setItem("vt_session", username); memoria.sessao = { username };
      return { entrou: true };
    }
    const livre = await sb.rpc("usuario_disponivel", { nome_usuario: username });
    if (livre.error) throw livre.error;
    if (livre.data === false) throw new Error("Esse nome de usuário já existe.");
    const { data, error } = await sb.auth.signUp({ email, password: senha, options: { data: { username, nome, whatsapp, posicao }, emailRedirectTo: new URL("login.html", location.href).href } });
    if (error) throw new Error(erroAmigavel(error));
    if (data.user && data.user.identities && data.user.identities.length === 0) throw new Error("Esse e-mail já está cadastrado.");
    if (!data.session) return { entrou: false }; // o Supabase está pedindo confirmação por e-mail
    if (foto) {
      try { const url = await db.subirFoto(foto, "perfis/" + data.user.id); await sb.from("perfis").update({ foto: url }).eq("id", data.user.id); } catch (e) { console.warn(e); }
    }
    return { entrou: true };
  },

  async entrar(identificador, senha) {
    const id = identificador.trim().toLowerCase(), num = id.replace(/\D/g, "");
    if (!NUVEM) {
      const h = await hash(senha);
      const u = ls.get("vt_users", []).find(u => u.senha === h && (u.email === id || u.username === (id.startsWith("@") ? id : "@" + id) || (num.length >= 10 && u.whatsapp === num)));
      if (!u) throw new Error("Usuário/e-mail/telefone ou senha incorretos.");
      localStorage.setItem("vt_session", u.username); return;
    }
    let email = id.includes("@") && !id.startsWith("@") ? id : null;
    if (!email) {
      const r = await sb.rpc("email_para_login", { identificador: id });
      if (r.error) throw new Error(erroAmigavel(r.error));
      email = r.data;
    }
    if (!email) throw new Error("Usuário/e-mail/telefone ou senha incorretos.");
    const { error } = await sb.auth.signInWithPassword({ email, password: senha });
    if (error) throw new Error(erroAmigavel(error));
  },

  async sair() {
    if (NUVEM) await sb.auth.signOut();
    localStorage.removeItem("vt_session"); memoria.sessao = null;
  },

  async salvarPerfil(u) {
    if (!NUVEM) {
      const us = ls.get("vt_users", []).map(x => x.username === u.username ? { ...x, ...u } : x);
      ls.set("vt_users", us); memoria.perfis = us; return;
    }
    let foto = u.foto || "";
    if (foto.startsWith("data:")) foto = await db.subirFoto(foto, "perfis/" + u.id);
    const { error } = await sb.from("perfis").update({ nome: u.nome, posicao: u.posicao, foto }).eq("id", u.id);
    if (error) throw error;
    if (u.whatsapp !== memoria.sessao.whatsapp) {
      const r = await sb.auth.updateUser({ data: { whatsapp: u.whatsapp } });
      if (r.error) throw r.error;
      memoria.sessao.whatsapp = u.whatsapp;
    }
    memoria.perfis = memoria.perfis.map(p => p.id === u.id ? { ...p, nome: u.nome, posicao: u.posicao, foto } : p);
  },

  /* ---------- esqueci a senha ---------- */
  /* nuvem: manda um link por e-mail. local: devolve um código de demonstração para mostrar na tela. */
  async pedirNovaSenha(identificador) {
    const id = identificador.trim().toLowerCase(), num = id.replace(/\D/g, "");
    if (!NUVEM) {
      const u = ls.get("vt_users", []).find(u => u.email === id || u.username === (id.startsWith("@") ? id : "@" + id) || (num.length >= 10 && u.whatsapp === num));
      if (!u) { sessionStorage.removeItem("vt_reset"); return { codigoDemo: null }; }
      const cod = String(Math.floor(100000 + Math.random() * 900000));
      sessionStorage.setItem("vt_reset", JSON.stringify({ username: u.username, cod: await hash(cod), exp: Date.now() + 10 * 6e4, tent: 0 }));
      return { codigoDemo: cod };
    }
    let email = id.includes("@") && !id.startsWith("@") ? id : null;
    if (!email) { const r = await sb.rpc("email_para_login", { identificador: id }); email = r.data; }
    if (email) {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: new URL("esqueci.html?recuperar=1", location.href).href });
      if (error) throw new Error(erroAmigavel(error));
    }
    return { link: true };
  },

  /* nuvem: troca a senha de quem abriu o link do e-mail. local: confere o código de demonstração. */
  async trocarSenha(novaSenha, codigo) {
    if (NUVEM) {
      const { error } = await sb.auth.updateUser({ password: novaSenha });
      if (error) throw new Error(erroAmigavel(error));
      await sb.auth.signOut(); return;
    }
    let p; try { p = JSON.parse(sessionStorage.getItem("vt_reset")); } catch { p = null; }
    if (!p || Date.now() > p.exp) throw new Error("Código inválido ou expirado. Peça um novo.");
    if (p.tent >= 5) { sessionStorage.removeItem("vt_reset"); throw new Error("Muitas tentativas. Peça um novo código."); }
    if (await hash(String(codigo).trim()) !== p.cod) { p.tent++; sessionStorage.setItem("vt_reset", JSON.stringify(p)); throw new Error("Código incorreto."); }
    const us = ls.get("vt_users", []), u = us.find(x => x.username === p.username); u.senha = await hash(novaSenha);
    ls.set("vt_users", us); sessionStorage.removeItem("vt_reset");
  },

  /* ---------- tempo real: avisa quando alguém muda um racha em outro aparelho ---------- */
  aoMudar(callback) {
    if (!NUVEM) return;
    let espera;
    sb.channel("rachas-ao-vivo")
      .on("postgres_changes", { event: "*", schema: "public", table: "rachas" }, p => {
        if (p.eventType === "DELETE") memoria.rachas = memoria.rachas.filter(r => r.id !== Number(p.old.id));
        else if (p.new && p.new.dados) guardarRacha(deLinhaRacha(p.new));
        clearTimeout(espera); espera = setTimeout(callback, 150);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "avaliacoes" }, p => {
        if (p.eventType === "DELETE") memoria.avals = memoria.avals.filter(a => a.id !== p.old.id);
        else if (p.new && p.new.dados) memoria.avals = memoria.avals.filter(a => a.id !== p.new.id).concat(deLinhaAval(p.new));
        clearTimeout(espera); espera = setTimeout(callback, 150);
      })
      .subscribe();
  }
};

function guardarRacha(r) {
  const i = memoria.rachas.findIndex(x => x.id === r.id);
  if (i >= 0) { if ((memoria.rachas[i]._v ?? -1) > (r._v ?? -1)) return; memoria.rachas[i] = r; }
  else memoria.rachas.unshift(r);
}
