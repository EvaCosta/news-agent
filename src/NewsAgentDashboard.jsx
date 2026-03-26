import { useState, useCallback, useRef } from "react";
import "./Dashboard.css";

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

async function callClaude({ model, messages, tools, max_tokens, token }) {
  const res = await fetch("/api/news", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, tools, max_tokens, token }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data;
}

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
  const [model, setModel] = useState("claude-haiku-4-5-20251001");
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
          addLog(`⏳ Aguardando 60s (rate limit)...`);
          await delay(60000);
        }
        isFirstSearch = false;

        addLog(`🔍 Buscando: ${topic.label}`);
        setAgentStatus("searching");

        try {
          const prompt = `Busque as últimas notícias sobre "${topic.keywords}". Retorne APENAS um JSON (sem markdown, sem backticks) com esta estrutura:
{"noticias": [{"titulo": "...", "resumo": "...", "fonte": "...", "url": "https://..."}]}
Retorne no máximo 3 notícias mais relevantes e recentes. Resumo deve ter 1-2 frases. IMPORTANTE: inclua a URL real de cada notícia no campo "url". Responda SOMENTE o JSON.`;

          let searchData = await callClaude({
            model,
            max_tokens: 1024,
            tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 1 }],
            token: getToken(),
            messages: [{ role: "user", content: prompt }],
          });

          const allCitations = [];
          const collectCitations = (content) => {
            if (!content) return;
            for (const block of content) {
              if (block.type === "web_search_tool_result" && block.content) {
                for (const r of block.content) {
                  if (r.type === "web_search_result") {
                    allCitations.push({ title: r.title, url: r.url });
                  }
                }
              }
            }
          };

          collectCitations(searchData.content);

          let messages = [{ role: "user", content: prompt }];
          let maxLoops = 5;

          while (searchData.stop_reason === "tool_use" && maxLoops > 0) {
            maxLoops--;
            addLog(`🔄 Processando resultados de busca...`);

            messages.push({ role: "assistant", content: searchData.content });

            const toolResults = searchData.content
              .filter((b) => b.type === "tool_use")
              .map((b) => ({ type: "tool_result", tool_use_id: b.id, content: "OK" }));

            messages.push({ role: "user", content: toolResults });

            searchData = await callClaude({
              model,
              max_tokens: 1024,
              tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 1 }],
              messages,
            });

            collectCitations(searchData.content);
          }

          addLog(`🔗 ${allCitations.length} citação(ões) encontrada(s)`);

          const textBlocks = searchData.content?.filter((b) => b.type === "text").map((b) => b.text).join("\n") || "";

          let news = [];
          try {
            const clean = textBlocks.replace(/```json|```/g, "").trim();
            const match = clean.match(/\{[\s\S]*"noticias"[\s\S]*\}/);
            if (match) {
              news = JSON.parse(match[0]).noticias || [];
            }
          } catch {
            addLog(`⚠️ Parse parcial para ${topic.label}`);
          }

          // Enrich with citation URLs
          news = news.map((n) => {
            if (!n.url || n.url === "https://...") {
              const c = allCitations.find((c) =>
                c.title && n.titulo && (
                  c.title.toLowerCase().includes(n.titulo.toLowerCase().slice(0, 20)) ||
                  n.titulo.toLowerCase().includes(c.title.toLowerCase().slice(0, 20))
                )
              );
              if (c) { n.url = c.url; if (!n.fonte) n.fonte = c.title; }
            }
            return n;
          });

          news.forEach((n, i) => {
            if (!n.url && allCitations[i]) {
              n.url = allCitations[i].url;
              if (!n.fonte) n.fonte = allCitations[i].title;
            }
          });

          if (news.length === 0 && allCitations.length > 0) {
            news = allCitations.slice(0, 3).map((c) => ({ titulo: c.title, resumo: "", fonte: c.title, url: c.url }));
          } else if (news.length === 0) {
            news = [{ titulo: `Últimas sobre ${topic.label}`, resumo: textBlocks.slice(0, 200), fonte: "Web", url: "" }];
          }

          addLog(`✅ ${news.length} notícia(s) para ${topic.label}`);
          groupNews.push({ topic, news });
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
          const parts = [`${emojis[count] || "▪️"} *${n.titulo}*`];
          count++;
          if (n.resumo) parts.push(`➤ ${n.resumo}`);
          if (n.fonte) parts.push(`📰 _${n.fonte}_`);
          if (n.url) parts.push(`🔗 ${n.url}`);
          allNews.push(n);
          return parts.join("\n");
        }).join("\n\n");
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
            {/* Model */}
            <div className="card">
              <h3 className="card-title">🧠 MODELO</h3>
              <div className="btn-row">
                {[
                  { v: "claude-haiku-4-5-20251001", l: "Haiku 4.5", sub: "Rápido" },
                  { v: "claude-sonnet-4-20250514", l: "Sonnet 4", sub: "Melhor" },
                ].map((m) => (
                  <button key={m.v} onClick={() => setModel(m.v)} className={`select-btn ${model === m.v ? "select-active" : ""}`}>
                    <strong>{m.l}</strong>
                    <span className="select-sub">{m.sub}</span>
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
                        <div key={j} className="news-item">
                          <div className="news-title">{j + 1}. {n.titulo}</div>
                          {n.resumo && <div className="news-summary">{n.resumo}</div>}
                          <div className="news-meta">
                            {n.fonte && <span className="news-fonte">📰 {n.fonte}</span>}
                            {n.url && <a href={n.url} target="_blank" rel="noopener noreferrer" className="news-link">🔗 Ver fonte</a>}
                          </div>
                        </div>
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
