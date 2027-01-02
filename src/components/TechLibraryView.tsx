import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  BookOpen,
  Download,
  ExternalLink,
  Link2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BUILTIN_TECH_GUIDES,
  detectArticleSource,
  isSafeHttpUrl,
  SCRIBD_QUICK_SEARCHES,
  TECH_GUIDE_CATEGORY_LABELS,
  type SavedExternalArticle,
  type TechGuideArticle,
  type TechGuideCategory,
} from '../data/techGuidesData';

const SAVED_ARTICLES_KEY = 'luccacell_tech_library_links_v1';
const BOOKMARKS_KEY = 'luccacell_tech_library_bookmarks_v1';

function loadSavedArticles(): SavedExternalArticle[] {
  try {
    const raw = window.localStorage.getItem(SAVED_ARTICLES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadBookmarks(): string[] {
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

interface TechLibraryViewProps {
  onOpenScrewMap?: () => void;
  onNotify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

type CategoryFilter = TechGuideCategory | 'todos' | 'favoritos';
type LibraryScope = 'guias' | 'salvos';

export function TechLibraryView({ onOpenScrewMap, onNotify }: TechLibraryViewProps) {
  const [scope, setScope] = useState<LibraryScope>('guias');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('todos');
  const [activeGuideId, setActiveGuideId] = useState<string | null>(null);
  const [savedArticles, setSavedArticles] = useState<SavedExternalArticle[]>(() =>
    loadSavedArticles()
  );
  const [bookmarkedGuideIds, setBookmarkedGuideIds] = useState<string[]>(() => loadBookmarks());

  // Inline add / edit form for external articles (Scribd / iFixit / YouTube / PDF)
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formCategory, setFormCategory] = useState<TechGuideCategory>('parafusos');
  const [formModel, setFormModel] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_ARTICLES_KEY, JSON.stringify(savedArticles));
    } catch {
      // ignora erro de quota
    }
  }, [savedArticles]);

  useEffect(() => {
    try {
      window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarkedGuideIds));
    } catch {
      // ignora erro de quota
    }
  }, [bookmarkedGuideIds]);

  const toggleGuideBookmark = (guideId: string) => {
    setBookmarkedGuideIds((prev) =>
      prev.includes(guideId) ? prev.filter((id) => id !== guideId) : [...prev, guideId]
    );
  };

  const toggleSavedFavorite = (articleId: string) => {
    setSavedArticles((prev) =>
      prev.map((a) => (a.id === articleId ? { ...a, favorite: !a.favorite } : a))
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setFormTitle('');
    setFormUrl('');
    setFormCategory('parafusos');
    setFormModel('');
    setFormNotes('');
    setFormError('');
    setFormOpen(false);
  };

  const startEditArticle = (article: SavedExternalArticle) => {
    setEditingId(article.id);
    setFormTitle(article.title);
    setFormUrl(article.url);
    setFormCategory(article.category);
    setFormModel(article.deviceModel || '');
    setFormNotes(article.notes || '');
    setFormError('');
    setFormOpen(true);
    setScope('salvos');
  };

  const handleSaveArticle = (e: React.FormEvent) => {
    e.preventDefault();
    const title = formTitle.trim();
    const url = formUrl.trim();
    if (!title) {
      setFormError('Informe um título para o artigo.');
      return;
    }
    if (url && !isSafeHttpUrl(url)) {
      setFormError('Informe um link válido começando com https:// ou http:// (ou deixe em branco para salvar só a anotação).');
      return;
    }
    const source: SavedExternalArticle['source'] = url ? detectArticleSource(url) : 'Outro';

    if (editingId) {
      setSavedArticles((prev) =>
        prev.map((a) =>
          a.id === editingId
            ? {
                ...a,
                title,
                url,
                source,
                category: formCategory,
                deviceModel: formModel.trim() || undefined,
                notes: formNotes.trim() || undefined,
              }
            : a
        )
      );
      onNotify?.('success', 'Artigo atualizado na sua biblioteca.');
    } else {
      const next: SavedExternalArticle = {
        id: `art-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        url,
        source,
        category: formCategory,
        deviceModel: formModel.trim() || undefined,
        notes: formNotes.trim() || undefined,
        favorite: false,
        createdAt: new Date().toISOString(),
      };
      setSavedArticles((prev) => [next, ...prev]);
      onNotify?.('success', 'Artigo salvo na sua biblioteca técnica!');
    }
    resetForm();
    setScope('salvos');
  };

  const handleDeleteArticle = (id: string) => {
    setSavedArticles((prev) => prev.filter((a) => a.id !== id));
    setConfirmDeleteId(null);
    onNotify?.('info', 'Artigo removido da biblioteca.');
  };

  const handleExportJson = () => {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        app: 'Lucca Cell Biblioteca Técnica',
        bookmarks: bookmarkedGuideIds,
        articles: savedArticles,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const href = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = `lucca-cell-biblioteca-tecnica-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(href);
      onNotify?.('success', 'Backup exportado em JSON.');
    } catch {
      onNotify?.('error', 'Não foi possível exportar o backup.');
    }
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const importedArticles: SavedExternalArticle[] = Array.isArray(parsed.articles)
          ? parsed.articles.filter(
              (item: unknown): item is SavedExternalArticle =>
                Boolean(item) &&
                typeof item === 'object' &&
                typeof (item as SavedExternalArticle).title === 'string' &&
                (!(item as SavedExternalArticle).url ||
                  isSafeHttpUrl((item as SavedExternalArticle).url))
            )
          : [];
        const importedBookmarks: string[] = Array.isArray(parsed.bookmarks)
          ? parsed.bookmarks.filter((x: unknown): x is string => typeof x === 'string')
          : [];

        if (importedArticles.length > 0) {
          setSavedArticles((prev) => {
            const existingIds = new Set(prev.map((a) => a.id));
            const merged = [...prev];
            for (const art of importedArticles) {
              if (!existingIds.has(art.id)) merged.push(art);
            }
            return merged;
          });
        }
        if (importedBookmarks.length > 0) {
          setBookmarkedGuideIds((prev) => Array.from(new Set([...prev, ...importedBookmarks])));
        }
        onNotify?.(
          'success',
          `${importedArticles.length} artigo(s) importado(s) para a biblioteca.`
        );
      } catch {
        onNotify?.('error', 'Arquivo inválido. Use um backup JSON gerado pelo próprio app.');
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const filteredGuides = useMemo(() => {
    const q = search.trim().toLowerCase();
    return BUILTIN_TECH_GUIDES.filter((g) => {
      if (category === 'favoritos' && !bookmarkedGuideIds.includes(g.id)) return false;
      if (category !== 'todos' && category !== 'favoritos' && g.category !== category) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.summary.toLowerCase().includes(q) ||
        g.appliesTo.toLowerCase().includes(q) ||
        g.sections.some(
          (s) =>
            s.heading.toLowerCase().includes(q) ||
            (s.body || '').toLowerCase().includes(q) ||
            (s.bullets || []).some((b) => b.toLowerCase().includes(q))
        )
      );
    });
  }, [search, category, bookmarkedGuideIds]);

  const filteredSaved = useMemo(() => {
    const q = search.trim().toLowerCase();
    return savedArticles.filter((a) => {
      if (category === 'favoritos' && !a.favorite) return false;
      if (category !== 'todos' && category !== 'favoritos' && a.category !== category) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.url.toLowerCase().includes(q) ||
        a.source.toLowerCase().includes(q) ||
        (a.deviceModel || '').toLowerCase().includes(q) ||
        (a.notes || '').toLowerCase().includes(q)
      );
    });
  }, [search, category, savedArticles]);

  const activeGuide: TechGuideArticle | null = useMemo(
    () => BUILTIN_TECH_GUIDES.find((g) => g.id === activeGuideId) || null,
    [activeGuideId]
  );

  if (activeGuide) {
    const isBookmarked = bookmarkedGuideIds.includes(activeGuide.id);
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveGuideId(null)}
            className="h-9 px-3 rounded-xl bg-[#111114] hover:bg-[#19191F] border border-white/[0.08] text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar para a biblioteca</span>
          </button>

          <div className="flex items-center gap-2">
            {activeGuide.category === 'parafusos' && onOpenScrewMap && (
              <button
                type="button"
                onClick={onOpenScrewMap}
                className="h-9 px-3 rounded-xl bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/40 text-[#F0D372] text-xs font-semibold whitespace-nowrap transition-colors"
              >
                Abrir mapa de parafusos
              </button>
            )}
            <button
              type="button"
              onClick={() => toggleGuideBookmark(activeGuide.id)}
              className={`h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                isBookmarked
                  ? 'bg-[#D4AF37] border-[#E5C158] text-black font-semibold'
                  : 'bg-[#111114] border-white/[0.08] text-zinc-300 hover:text-white'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{isBookmarked ? 'Favorito' : 'Favoritar'}</span>
            </button>
          </div>
        </div>

        <article className="rounded-2xl bg-[#111114] border border-white/[0.08] p-5 sm:p-7 space-y-6">
          <header className="space-y-2 pb-5 border-b border-white/[0.07]">
            <p className="text-xs text-zinc-400">
              <span>{TECH_GUIDE_CATEGORY_LABELS[activeGuide.category]}</span>
              <span aria-hidden="true"> · </span>
              <span>{activeGuide.appliesTo}</span>
              <span aria-hidden="true"> · </span>
              <span className="font-mono-tabular">{activeGuide.readTimeMin} min de leitura</span>
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
              {activeGuide.title}
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed max-w-3xl">
              {activeGuide.summary}
            </p>
          </header>

          <div className="space-y-6">
            {activeGuide.sections.map((section, idx) => (
              <section key={idx} className="space-y-3">
                <h3 className="font-display text-base font-bold text-white">{section.heading}</h3>

                {section.body && (
                  <p className="text-sm text-zinc-300 leading-relaxed max-w-3xl">{section.body}</p>
                )}

                {section.warning && (
                  <div className="rounded-xl bg-amber-500/[0.09] border border-amber-500/30 p-3.5 flex items-start gap-2.5 max-w-3xl">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <p className="text-xs sm:text-sm text-amber-100/95 leading-relaxed">
                      {section.warning}
                    </p>
                  </div>
                )}

                {section.bullets && (
                  <ul className="space-y-2 max-w-3xl">
                    {section.bullets.map((bullet, bIdx) => (
                      <li
                        key={bIdx}
                        className="text-sm text-zinc-300 flex items-start gap-2.5 leading-relaxed"
                      >
                        <span className="font-mono-tabular text-xs text-[#D4AF37] mt-1 shrink-0">
                          0{bIdx + 1}.
                        </span>
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {section.table && (
                  <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#0C0C0F] text-zinc-400 border-b border-white/[0.08]">
                        <tr>
                          {section.table.headers.map((h) => (
                            <th key={h} className="py-2.5 px-3.5 font-semibold whitespace-nowrap">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05] bg-[#0A0A0D]">
                        {section.table.rows.map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-white/[0.02]">
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className={`py-2.5 px-3.5 leading-snug ${
                                  cIdx === 0
                                    ? 'font-mono-tabular font-semibold text-white whitespace-nowrap'
                                    : 'text-zinc-300'
                                }`}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            Biblioteca Técnica
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400">
            Guias rápidos offline e cofre para salvar seus artigos do Scribd, iFixit e anotações de bancada
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormOpen((v) => !v);
            setEditingId(null);
            setFormError('');
          }}
          className="w-full sm:w-auto h-10 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Salvar artigo / link</span>
        </button>
      </div>

      {/* Inline Add/Edit Article Form */}
      {formOpen && (
        <form
          onSubmit={handleSaveArticle}
          className="rounded-2xl bg-[#111114] border border-[#D4AF37]/35 p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-white">
              {editingId ? 'Editar artigo salvo' : 'Salvar novo artigo ou link'}
            </h3>
            <button
              type="button"
              onClick={resetForm}
              aria-label="Fechar formulário"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="art-title" className="text-xs text-zinc-400 block">
                Título *
              </label>
              <input
                id="art-title"
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Ex: Mapa de parafusos iPhone 13 Pro (Scribd)"
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-white/[0.09] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="art-url" className="text-xs text-zinc-400 block">
                Link (Scribd, iFixit, YouTube, PDF — opcional)
              </label>
              <input
                id="art-url"
                type="url"
                value={formUrl}
                onChange={(e) => setFormUrl(e.target.value)}
                placeholder="https://pt.scribd.com/document/..."
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-white/[0.09] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="art-cat" className="text-xs text-zinc-400 block">
                Categoria
              </label>
              <select
                id="art-cat"
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value as TechGuideCategory)}
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-white/[0.09] text-sm text-white focus:outline-none focus:border-[#D4AF37]"
              >
                {(Object.keys(TECH_GUIDE_CATEGORY_LABELS) as TechGuideCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {TECH_GUIDE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="art-model" className="text-xs text-zinc-400 block">
                Modelo (opcional)
              </label>
              <input
                id="art-model"
                type="text"
                value={formModel}
                onChange={(e) => setFormModel(e.target.value)}
                placeholder="Ex: iPhone 11 / 12 Pro / Todos"
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-white/[0.09] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="art-notes" className="text-xs text-zinc-400 block">
              Resumo / trechos importantes para ler offline dentro do app
            </label>
            <textarea
              id="art-notes"
              rows={3}
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder="Cole aqui as medidas, ordem dos parafusos ou dicas do artigo para consultar direto na bancada..."
              className="w-full px-3 py-2.5 rounded-xl bg-[#09090B] border border-white/[0.09] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#D4AF37] resize-y"
            />
          </div>

          {formError && <p className="text-xs text-rose-400">{formError}</p>}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={resetForm}
              className="h-9 px-3.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 text-xs font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black text-xs font-semibold"
            >
              {editingId ? 'Salvar alterações' : 'Adicionar à biblioteca'}
            </button>
          </div>
        </form>
      )}

      {/* Scope Switch + Search + Category Filters */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#111114] border border-white/[0.08] w-fit">
            <button
              type="button"
              onClick={() => setScope('guias')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                scope === 'guias' ? 'bg-white/[0.12] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Guias do App <span className="font-mono-tabular opacity-70">({BUILTIN_TECH_GUIDES.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setScope('salvos')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                scope === 'salvos'
                  ? 'bg-white/[0.12] text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Meus Links <span className="font-mono-tabular opacity-70">({savedArticles.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-1 sm:max-w-md">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar guia, erro (ex: 4013), modelo ou nota..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#111114] border border-white/[0.08] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#D4AF37]/70"
              />
            </div>

            {scope === 'salvos' && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleExportJson}
                  title="Exportar backup da biblioteca (JSON)"
                  className="w-10 h-10 rounded-xl bg-[#111114] hover:bg-[#19191F] border border-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center"
                >
                  <Download className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Importar backup da biblioteca (JSON)"
                  className="w-10 h-10 rounded-xl bg-[#111114] hover:bg-[#19191F] border border-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center"
                >
                  <Upload className="w-4 h-4" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportJson}
                  className="hidden"
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'todos', label: 'Todos' },
              { id: 'favoritos', label: 'Favoritos' },
              ...(Object.keys(TECH_GUIDE_CATEGORY_LABELS) as TechGuideCategory[]).map((cat) => ({
                id: cat,
                label: TECH_GUIDE_CATEGORY_LABELS[cat],
              })),
            ] as { id: CategoryFilter; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.id)}
              className={`h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                category === item.id
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37]/45 text-[#F0D372]'
                  : 'bg-[#111114] border-white/[0.08] text-zinc-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content Grid */}
      {scope === 'guias' ? (
        filteredGuides.length === 0 ? (
          <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-8 text-center space-y-2">
            <BookOpen className="w-6 h-6 text-zinc-500 mx-auto" />
            <p className="text-sm font-medium text-zinc-200">Nenhum guia encontrado</p>
            <p className="text-xs text-zinc-500">
              Ajuste a busca ou mude o filtro de categoria acima.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredGuides.map((guide) => {
              const bookmarked = bookmarkedGuideIds.includes(guide.id);
              return (
                <article
                  key={guide.id}
                  onClick={() => setActiveGuideId(guide.id)}
                  className="cursor-pointer rounded-2xl bg-[#111114] hover:bg-[#16161B] border border-white/[0.08] hover:border-white/[0.18] p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs text-zinc-400">
                        {TECH_GUIDE_CATEGORY_LABELS[guide.category]}
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono-tabular">{guide.readTimeMin} min</span>
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleGuideBookmark(guide.id);
                        }}
                        aria-label={bookmarked ? 'Remover dos favoritos' : 'Favoritar guia'}
                        className={`p-1 rounded-md transition-colors ${
                          bookmarked ? 'text-[#D4AF37]' : 'text-zinc-500 hover:text-zinc-200'
                        }`}
                      >
                        <Bookmark className="w-4 h-4" fill={bookmarked ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                    <h3 className="font-display text-base font-bold text-white leading-snug">
                      {guide.title}
                    </h3>
                    <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">
                      {guide.summary}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-white/[0.06] flex items-center justify-between text-xs">
                    <span className="text-zinc-500 truncate">{guide.appliesTo}</span>
                    <span className="text-[#EED06B] font-medium shrink-0 ml-2">Ler guia →</span>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : filteredSaved.length === 0 ? (
        <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-8 text-center space-y-3">
          <Link2 className="w-6 h-6 text-[#D4AF37] mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-white">
              {savedArticles.length === 0
                ? 'Sua lista de links do Scribd e PDFs está vazia'
                : 'Nenhum artigo salvo corresponde ao filtro'}
            </p>
            <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
              Não é possível importar documentos do Scribd automaticamente por restrição do site,
              mas você pode salvar o link e colar o resumo técnico aqui para consultar tudo no app.
            </p>
          </div>
          {savedArticles.length === 0 && (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="h-9 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Salvar primeiro artigo</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredSaved.map((article) => (
            <article
              key={article.id}
              className="rounded-2xl bg-[#111114] border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs text-zinc-400">
                    <span className="text-[#EED06B] font-medium">{article.source}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{TECH_GUIDE_CATEGORY_LABELS[article.category]}</span>
                    {article.deviceModel && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="text-zinc-300">{article.deviceModel}</span>
                      </>
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => toggleSavedFavorite(article.id)}
                    aria-label={article.favorite ? 'Desfavoritar' : 'Favoritar'}
                    className={`p-1 rounded-md transition-colors ${
                      article.favorite ? 'text-[#D4AF37]' : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    <Bookmark
                      className="w-4 h-4"
                      fill={article.favorite ? 'currentColor' : 'none'}
                    />
                  </button>
                </div>

                <h3 className="font-display text-base font-bold text-white leading-snug">
                  {article.title}
                </h3>

                {article.notes && (
                  <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-line bg-[#09090B] border border-white/[0.06] rounded-xl p-3">
                    {article.notes}
                  </p>
                )}
              </div>

              <div className="pt-2.5 border-t border-white/[0.06] flex items-center justify-between gap-2 flex-wrap">
                {article.url ? (
                  <a
                    href={article.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Abrir no {article.source}</span>
                  </a>
                ) : (
                  <span className="text-[11px] text-zinc-500">Anotação offline</span>
                )}

                {confirmDeleteId === article.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDeleteArticle(article.id)}
                      className="h-8 px-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[11px] font-semibold"
                    >
                      Excluir
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="h-8 px-2 rounded-lg bg-white/[0.08] text-zinc-300 text-[11px]"
                    >
                      Não
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEditArticle(article)}
                      aria-label="Editar artigo"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(article.id)}
                      aria-label="Excluir artigo"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Quick Search Shortcuts on pt.scribd.com */}
      <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-4 sm:p-5 space-y-3">
        <div className="space-y-0.5">
          <h3 className="text-sm font-display font-bold text-white">
            Pesquisar rápido no Scribd (pt.scribd.com)
          </h3>
          <p className="text-xs text-zinc-400">
            Abra uma busca pronta no Scribd, copie o link ou resumo útil e salve acima para deixar tudo reunido no app.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {SCRIBD_QUICK_SEARCHES.map((item) => {
            const href = `https://pt.scribd.com/search?query=${encodeURIComponent(item.query)}`;
            return (
              <a
                key={item.query}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-[#09090B] hover:bg-[#16161C] border border-white/[0.07] hover:border-[#D4AF37]/40 p-3 flex flex-col justify-between gap-2 transition-colors"
              >
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-zinc-100 leading-snug">{item.label}</p>
                  <p className="text-[11px] text-zinc-500 leading-snug">{item.description}</p>
                </div>
                <span className="text-[11px] text-[#EED06B] inline-flex items-center gap-1 font-medium">
                  Buscar <ExternalLink className="w-3 h-3" />
                </span>
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
}
