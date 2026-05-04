import { useState, useCallback, useRef } from "react";
import "./Dashboard.css";

const RichNewsCard = ({ news: n, index, topicEmoji }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const imageQuery = n.imagem_query || n.titulo || "news";
  const imageUrl = `https://source.unsplash.com/featured/600x200?${encodeURIComponent(imageQuery)}`;

  return (
    <div className="news-rich-card">
      <div className={`news-rich-img-wrap${imgFailed ? " failed" : ""}`}>
        {!imgFailed && (
          <img
            className="news-rich-img-el"
            src={imageUrl}
            alt=""
            onError={() => setImgFailed(true)}
          />
        )}
        <div className="news-rich-img-overlay" />
        <span className="news-rich-img-num">#{index + 1}</span>
        {topicEmoji && <span className="news-rich-img-emoji">{topicEmoji}</span>}
      </div>
      <div className="news-rich-body">
        {n.fonte && <div className="news-rich-fonte">📰 {n.fonte}</div>}
        <div className="news-rich-title">{n.titulo}</div>
        {n.manchete && <div className="news-rich-manchete">{n.manchete}</div>}
        {n.resumo && <div className="news-rich-resumo">{n.resumo}</div>}
        {n.destaque && (
          <div className="news-rich-destaque">
            <span>⚡</span><span>{n.destaque}</span>
          </div>
        )}
        <div className="news-rich-footer">
          {n.hashtags?.length > 0 && (
            <div className="news-rich-tags">
              {n.hashtags.map((h, i) => <span key={i} className="news-rich-tag">{h}</span>)}
            </div>
          )}
          {n.url && (
            <a href={n.url} target="_blank" rel="noopener noreferrer" className="news-rich-link">
              🔗 Ver fonte
            </a>
          )}
        </div>
      </div>
    </div>
  );
};

const GROUP_CONFIGS = [
  {
    id: 1,
    name: "Girls da TI",
    active: true,
    topics: [
      { label: "Mulheres na Tecnologia", emoji: "👩‍💻", keywords: "mulheres tecnologia programação carreira TI 2026" },
      { label: "Vagas & Carreira Tech", emoji: "💼", keywords: "vagas emprego tecnologia carreira desenvolvedora 2026" },
      { label: "Comunidade Tech", emoji: "🤝", keywords: "comunidade tecnologia eventos meetup diversidade TI 2026" },
    ],
  },
  {
    id: 2,
    name: "Backend",
    active: true,
    topics: [
      { label: "Backend & APIs", emoji: "⚙️", keywords: "backend API REST microserviços Node Python Java 2026" },
      { label: "DevOps & Cloud", emoji: "☁️", keywords: "DevOps cloud AWS Azure Kubernetes Docker deploy 2026" },
      { label: "Banco de Dados", emoji: "🗄️", keywords: "banco dados PostgreSQL MongoDB Redis performance 2026" },
    ],
  },
  {
    id: 3,
    name: "IA (Inteligência Artificial)",
    active: true,
    topics: [
      { label: "IA Generativa", emoji: "🤖", keywords: "inteligência artificial generativa ChatGPT Claude LLM 2026" },
      { label: "Machine Learning", emoji: "🧠", keywords: "machine learning deep learning modelos treinamento 2026" },
      { label: "IA no Brasil", emoji: "🇧🇷", keywords: "inteligência artificial Brasil startups regulação 2026" },
    ],
  },
];

const StatusBadge = ({ status }) => {
  const styles = {
    idle: { bg: "#374151", text: "#9CA3AF", label: "Aguardando" },
    searching: { bg: "#1E3A5F", text: "#60A5FA", label: "Buscando..." },
    composing: { bg: "#3B2F63", text: "#A78BFA", label: "Montando..." },
    done: { bg: "#14532D", text: "#4ADE80", label: "Pronto" },
    error: { bg: "#7F1D1D", text: "#F87171", label: "Erro" },
  };
  const s = styles[status] || styles.idle;
  return (
    <span className="badge" style={{ background: s.bg, color: s.text }}>
      {s.label}
    </span>
  );
};

async function searchNews({ keywords, tier, maxResults, token }) {
  const res = await fetch("/api/news", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ keywords, tier, maxResults, token }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data;
}

const TIERS = [
  { value: "best", label: "Melhor", sub: "Padrão" },
  { value: "fast", label: "Rápido", sub: "Leve" },
];

export default function NewsAgentDashboard() {
  const [authed, setAuthed] = useState(() => !!sessionStorage.getItem("news_agent_token"));
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  const getToken = () => sessionStorage.getItem("news_agent_token") || "";

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError("");
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: loginPassword }),
      });
      const data = await res.json();
      if (data.ok) {
        sessionStorage.setItem("news_agent_token", loginPassword);
        setAuthed(true);
      } else {
        setLoginError(data.error || "Senha incorreta");
      }
    } catch {
      setLoginError("Erro de conexão");
    }
    setLoginLoading(false);
  };

  const handleLogout = () => {
    sessionStorage.removeItem("news_agent_token");
    setAuthed(false);
    setLoginPassword("");
  };

  const [groups, setGroups] = useState(GROUP_CONFIGS);
  const [results, setResults] = useState([]);
  const [agentStatus, setAgentStatus] = useState("idle");
  const [logs, setLogs] = useState([]);
  const [activeTab, setActiveTab] = useState("config");
  const [tone, setTone] = useState("profissional");
  const [tier, setTier] = useState("best");
  const [copiedId, setCopiedId] = useState(null);
  const abortRef = useRef(false);

  const delay = (ms) => new Promise((r) => setTimeout(r, ms));

  const addLog = useCallback((msg) => {
    setLogs((prev) => [...prev, { time: new Date().toLocaleTimeString("pt-BR"), msg }]);
  }, []);

  const toggleGroup = (id) => setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, active: !g.active } : g)));

  const copyToClipboard = async (text, id) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const runAgent = async () => {
    abortRef.current = false;
    setResults([]);
    setAgentStatus("searching");
    setLogs([]);
    setActiveTab("results");
    addLog("🚀 Agente iniciado");

    const activeGroups = groups.filter((g) => g.active);
    if (activeGroups.length === 0) {
      addLog("⚠️ Nenhum grupo ativo");
      setAgentStatus("idle");
      return;
    }

    const allResults = [];
    let isFirstSearch = true;

    for (const group of activeGroups) {
      if (abortRef.current) break;
      addLog(`\n💬 === ${group.name.toUpperCase()} ===`);

      const groupNews = [];

      for (const topic of group.topics) {
        if (abortRef.current) break;

        if (!isFirstSearch) {
          addLog(`⏳ Aguardando 7s (rate limit)...`);
          await delay(7000);
        }
        isFirstSearch = false;

        addLog(`🔍 Buscando: ${topic.label}`);
        setAgentStatus("searching");

        try {
          const { news, citations } = await searchNews({
            keywords: topic.keywords,
            tier,
            maxResults: 3,
            token: getToken(),
          });

          addLog(`🔗 ${citations.length} citação(ões) encontrada(s)`);

          const finalNews = news.length > 0
            ? news
            : [{ titulo: `Últimas sobre ${topic.label}`, resumo: "", fonte: "Web", url: "" }];

          addLog(`✅ ${finalNews.length} notícia(s) para ${topic.label}`);
          groupNews.push({ topic, news: finalNews });
        } catch (err) {
          addLog(`❌ Erro em ${topic.label}: ${err.message}`);
          groupNews.push({ topic, news: [] });
        }
      }

      if (abortRef.current) break;
      setAgentStatus("composing");
      addLog(`✍️ Montando mensagem para ${group.name}`);

      const today = new Date().toLocaleDateString("pt-BR");
      const emojis = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣"];
      let count = 0;
      const allNews = [];

      const sections = groupNews.filter((gn) => gn.news.length > 0).map((gn) => {
        const lines = gn.news.slice(0, 3).map((n) => {
          const numEmoji = emojis[count] || "▪️";
          count++;
          const parts = [`${numEmoji} *${n.titulo}*`];
          if (n.manchete) parts.push(`💡 _${n.manchete}_`);
          if (n.resumo) parts.push(`\n${n.resumo}`);
          if (n.destaque) parts.push(`\n⚡ *Destaque:* ${n.destaque}`);
          const meta = [];
          if (n.fonte) meta.push(`📰 _${n.fonte}_`);
          if (n.url) meta.push(`🔗 ${n.url}`);
          if (meta.length) parts.push(meta.join("  |  "));
          if (n.hashtags?.length) parts.push(n.hashtags.join(" "));
          allNews.push({ ...n, _topicEmoji: gn.topic.emoji });
          return parts.join("\n");
        }).join("\n\n- - - - - - -\n\n");
        return `${gn.topic.emoji} *${gn.topic.label.toUpperCase()}*\n\n${lines}`;
      }).join("\n\n━━━━━━━━━━━━━━━\n\n");

      const message = [
        `⚡⚡⚡⚡⚡⚡⚡⚡⚡⚡`,
        ``, `💬 *${group.name.toUpperCase()}*`, `📅 ${today}`, ``,
        `━━━━━━━━━━━━━━━`, ``,
        sections,
        ``, `━━━━━━━━━━━━━━━`, ``,
        `📡 *Curadoria por IA*`,
        `_Notícias verificadas com fontes_`,
        `_Compartilhe com quem precisa saber!_ 🔄`,
        ``, `⚡⚡⚡⚡⚡⚡⚡⚡⚡⚡`,
      ].join("\n");

      allResults.push({ groupName: group.name, groupId: group.id, news: allNews, message, status: allNews.length > 0 ? "done" : "error" });
      setResults([...allResults]);
      addLog(`📱 Mensagem pronta para ${group.name} (${allNews.length} notícias)`);
    }

    setAgentStatus("done");
    addLog("🏁 Agente finalizado!");
  };

  const stopAgent = () => {
    abortRef.current = true;
    setAgentStatus("idle");
    addLog("⛔ Agente interrompido pelo usuário");
  };

  const isRunning = agentStatus === "searching" || agentStatus === "composing";

  if (!authed) {
    return (
      <div className="app">
        <div className="login-wrapper">
          <div className="login-card">
            <span className="login-icon">📡</span>
            <h1 className="login-title">News Agent</h1>
            <p className="login-sub">Digite a senha para acessar</p>
            <form onSubmit={handleLogin} className="login-form">
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Senha"
                className="login-input"
                autoFocus
              />
              <button type="submit" className="login-btn" disabled={loginLoading || !loginPassword}>
                {loginLoading ? "Entrando..." : "Entrar"}
              </button>
              {loginError && <p className="login-error">{loginError}</p>}
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      {/* Header */}
      <header className="header">
        <div className="container">
          <div className="header-row">
            <span className="header-icon">📡</span>
            <h1 className="header-title">News Agent</h1>
            <StatusBadge status={agentStatus} />
            <button onClick={handleLogout} className="logout-btn" title="Sair">Sair</button>
          </div>
          <p className="header-sub">Varredura inteligente de notícias → WhatsApp</p>
        </div>
      </header>

      <div className="container main">
        {/* Tabs */}
        <div className="tabs">
          {[
            { key: "config", label: "Configurar", icon: "⚙️" },
            { key: "results", label: "Resultados", icon: "📋" },
            { key: "logs", label: "Logs", icon: "🖥️" },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`tab ${activeTab === t.key ? "tab-active" : ""}`}
            >
              <span className="tab-icon">{t.icon}</span>
              <span className="tab-text">{t.label}</span>
            </button>
          ))}
        </div>

        {/* CONFIG */}
        {activeTab === "config" && (
          <div className="stack">
            {/* Modo */}
            <div className="card">
              <h3 className="card-title">🧠 MODO</h3>
              <div className="btn-row">
                {TIERS.map((t) => (
                  <button key={t.value} onClick={() => setTier(t.value)} className={`select-btn ${tier === t.value ? "select-active" : ""}`}>
                    <strong>{t.label}</strong>
                    <span className="select-sub">{t.sub}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Groups */}
            <div className="card">
              <h3 className="card-title">💬 GRUPOS & TEMAS</h3>
              <div className="stack-sm">
                {groups.map((g) => (
                  <div key={g.id} className={`group-card ${g.active ? "" : "group-inactive"}`}>
                    <div className="group-header">
                      <div className="toggle" onClick={() => toggleGroup(g.id)} data-active={g.active}>
                        <div className="toggle-dot" />
                      </div>
                      <h4 className="group-name">{g.name}</h4>
                    </div>
                    <div className="topic-tags">
                      {g.topics.map((t, j) => (
                        <span key={j} className="tag">{t.emoji} {t.label}</span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Tone */}
            <div className="card">
              <h3 className="card-title">✍️ TOM DA MENSAGEM</h3>
              <div className="btn-row">
                {["profissional", "casual", "executivo"].map((t) => (
                  <button key={t} onClick={() => setTone(t)} className={`select-btn ${tone === t ? "select-active" : ""}`}>
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {/* Run */}
            <button
              onClick={isRunning ? stopAgent : runAgent}
              disabled={groups.filter((g) => g.active).length === 0}
              className={`run-btn ${isRunning ? "run-stop" : ""}`}
            >
              {isRunning ? "⛔ Parar Agente" : "🚀 Executar Agente"}
            </button>

            <p className="hint">
              Ao clicar em enviar, a mensagem é copiada e o WhatsApp Web abre. Só colar (Ctrl+V) e enviar.
            </p>
          </div>
        )}

        {/* RESULTS */}
        {activeTab === "results" && (
          <div className="stack">
            {results.length === 0 && (
              <div className="empty">
                <p className="empty-icon">📭</p>
                <p>Execute o agente para ver os resultados</p>
              </div>
            )}
            {results.map((r, i) => (
              <div key={i} className="result-card">
                <div className="result-header">
                  <span className="result-title">💬 {r.groupName}</span>
                  <StatusBadge status={r.status} />
                </div>
                <div className="result-body">
                  {r.news?.length > 0 && (
                    <div className="news-list">
                      {r.news.map((n, j) => (
                        <RichNewsCard key={j} news={n} index={j} topicEmoji={n._topicEmoji} />
                      ))}
                    </div>
                  )}

                  <details className="preview-details">
                    <summary>📱 Preview WhatsApp</summary>
                    <div className="preview-box">{r.message}</div>
                  </details>

                  <div className="action-row">
                    <button onClick={() => copyToClipboard(r.message, `copy-${i}`)} className={`btn-copy ${copiedId === `copy-${i}` ? "btn-copied" : ""}`}>
                      {copiedId === `copy-${i}` ? "✅ Copiada!" : "📋 Copiar"}
                    </button>
                    <button
                      onClick={async () => { await copyToClipboard(r.message, `send-${i}`); window.open("https://web.whatsapp.com", "_blank"); }}
                      className={`btn-send ${copiedId === `send-${i}` ? "btn-sent" : ""}`}
                    >
                      {copiedId === `send-${i}` ? "✅ Cole no grupo!" : `📲 ${r.groupName}`}
                    </button>
                  </div>
                  <p className="hint" style={{ marginTop: 8 }}>
                    Clique em enviar → mensagem copiada → cole (Ctrl+V) no grupo e envie
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* LOGS */}
        {activeTab === "logs" && (
          <div className="log-box">
            {logs.length === 0 ? (
              <p className="empty" style={{ padding: 40 }}>Nenhum log ainda. Execute o agente.</p>
            ) : (
              logs.map((l, i) => (
                <div key={i} className="log-line">
                  <span className="log-time">[{l.time}]</span>
                  {l.msg}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
