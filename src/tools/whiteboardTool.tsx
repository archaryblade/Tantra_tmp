import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  Eraser,
  GitBranch,
  Highlighter,
  Layers,
  LayoutGrid,
  Network,
  PenTool,
  Plus,
  Redo2,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { MathText } from '../components/MathText.tsx';
import { AppSelect } from '../components/ui.tsx';
import { BUILTIN_FSRS_CARDS, fsrsRetrievability } from '../lib/practiceEngine.ts';
import { getSubjectLabelI18n } from '../lib/i18n.ts';
import { useI18n } from '../hooks/useI18n.ts';
import { clamp } from '../lib/math.ts';
import { readJSON, writeJSON } from '../lib/safeStorage.ts';
import type { FormulaCard, FsrsCard } from '../types.ts';
import { BUILTIN_FORMULAS } from './formulaSheetTool.tsx';
import type { ToolPlugin, ToolPluginContext } from './types.ts';

type WorkspaceMode = 'mindmap' | 'whiteboard';
type DrawTool = 'pen' | 'highlighter' | 'eraser';

interface StrokePath {
  id: string;
  tool: DrawTool;
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

interface MindNode {
  id: string;
  label: string;
  x: number;
  y: number;
  color: string;
  linkedFormulaId?: string;
  linkedCardId?: string;
}

interface MindEdge {
  id: string;
  from: string;
  to: string;
}

interface BoardScene {
  strokes: StrokePath[];
  nodes: MindNode[];
  edges: MindEdge[];
}

const STORAGE_KEY = 'learnos_whiteboard_v1';
const MAX_HISTORY = 40;
const CANVAS_W = 960;
const CANVAS_H = 540;

const COLORS = [
  '#38bdf8',
  '#60a5fa',
  '#818cf8',
  '#a78bfa',
  '#e879f9',
  '#fb7185',
  '#f87171',
  '#fb923c',
  '#fbbf24',
  '#a3e635',
  '#34d399',
  '#2dd4bf',
  '#f8fafc',
  '#1e293b',
];

function cloneScene(s: BoardScene): BoardScene {
  return {
    strokes: s.strokes.map((st) => ({ ...st, points: st.points.map((p) => ({ ...p })) })),
    nodes: s.nodes.map((n) => ({ ...n })),
    edges: s.edges.map((e) => ({ ...e })),
  };
}

function loadSavedScene(): BoardScene {
  const p = readJSON<Partial<BoardScene> | null>(STORAGE_KEY, null);
  if (p) {
    return {
      strokes: Array.isArray(p.strokes) ? p.strokes : [],
      nodes: Array.isArray(p.nodes) ? p.nodes : [],
      edges: Array.isArray(p.edges) ? p.edges : [],
    };
  }
  return {
    strokes: [],
    nodes: [
      {
        id: 'n_root',
        label: 'Kinematics & SHM',
        x: 480,
        y: 120,
        color: '#38bdf8',
        linkedFormulaId: 'bf_kinematics',
      },
      {
        id: 'n_b1',
        label: 'Simple Harmonic Motion',
        x: 280,
        y: 280,
        color: '#34d399',
        linkedFormulaId: 'bf_shm',
        linkedCardId: 'fc_1',
      },
      {
        id: 'n_b2',
        label: 'EMF & Circuits',
        x: 680,
        y: 280,
        color: '#fbbf24',
        linkedFormulaId: 'bf_circuits',
        linkedCardId: 'fc_2',
      },
    ],
    edges: [
      { id: 'e_1', from: 'n_root', to: 'n_b1' },
      { id: 'e_2', from: 'n_root', to: 'n_b2' },
    ],
  };
}

function getCardRetrievability(card: FsrsCard): number {
  if (card.reps === 0 && !card.lastReviewedAt) {
    return card.dueAt <= Date.now() ? 0.55 : 1;
  }
  const elapsedDays = card.lastReviewedAt
    ? Math.max(0, (Date.now() - card.lastReviewedAt) / 86_400_000)
    : card.elapsedDays;
  return fsrsRetrievability(elapsedDays, Math.max(0.1, card.stability));
}

function getRetrievabilityVisual(r: number | null, isSi: boolean): {
  borderColor: string | null;
  badgeText: string;
  badgeCls: string;
} {
  if (r === null) {
    return { borderColor: null, badgeText: isSi ? 'සම්බන්ධ නැත' : 'Unlinked', badgeCls: 'text-slate-400' };
  }
  const pct = Math.round(r * 100);
  if (r >= 0.85) {
    return { borderColor: '#10b981', badgeText: isSi ? `මතකය ${pct}% · නැවුම්` : `R=${pct}% · Fresh`, badgeCls: 'text-emerald-300' };
  }
  if (r >= 0.65) {
    return { borderColor: '#f59e0b', badgeText: isSi ? `මතකය ${pct}% · මැකෙමින්` : `R=${pct}% · Fading`, badgeCls: 'text-amber-300' };
  }
  return { borderColor: '#f43f5e', badgeText: isSi ? `මතකය ${pct}% · නියමිතයි` : `R=${pct}% · Due`, badgeCls: 'text-rose-300' };
}

const WhiteboardPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';
  const [scene, setScene] = useState<BoardScene>(() => loadSavedScene());
  const [undoStack, setUndoStack] = useState<BoardScene[]>([]);
  const [redoStack, setRedoStack] = useState<BoardScene[]>([]);
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('mindmap');
  const [drawTool, setDrawTool] = useState<DrawTool>('pen');
  const [color, setColor] = useState('#38bdf8');
  const [strokeWidth, setStrokeWidth] = useState(3);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState('');
  const [newNodeLabel, setNewNodeLabel] = useState('');
  const [connectDraft, setConnectDraft] = useState<{
    fromId: string;
    toX: number;
    toY: number;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const drawingStrokeRef = useRef<StrokePath | null>(null);
  const draggingNodeRef = useRef<{
    id: string;
    moved: boolean;
    originScene: BoardScene;
  } | null>(null);

  const allFormulas: FormulaCard[] = useMemo(() => {
    const custom = ctx.db.formulaCards || [];
    const customIds = new Set(custom.map((c) => c.id));
    return [...custom, ...BUILTIN_FORMULAS.filter((b) => !customIds.has(b.id))];
  }, [ctx.db.formulaCards]);

  const allFsrsCards: FsrsCard[] = useMemo(() => {
    const saved = ctx.db.fsrsCards || [];
    const savedIds = new Set(saved.map((c) => c.id));
    return [...saved, ...BUILTIN_FSRS_CARDS.filter((b) => !savedIds.has(b.id))];
  }, [ctx.db.fsrsCards]);

  useEffect(() => {
    writeJSON(STORAGE_KEY, scene);
  }, [scene]);

  const commitScene = useCallback((updater: (prev: BoardScene) => BoardScene) => {
    setScene((prev) => {
      const next = updater(prev);
      setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), cloneScene(prev)]);
      setRedoStack([]);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const target = u[u.length - 1];
      setScene((cur) => {
        setRedoStack((r) => [...r.slice(-(MAX_HISTORY - 1)), cloneScene(cur)]);
        return cloneScene(target);
      });
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const target = r[r.length - 1];
      setScene((cur) => {
        setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), cloneScene(cur)]);
        return cloneScene(target);
      });
      return r.slice(0, -1);
    });
  }, []);

  const deleteSelectedNode = useCallback(() => {
    if (!selectedNodeId) return;
    const delId = selectedNodeId;
    commitScene((prev) => ({
      ...prev,
      nodes: prev.nodes.filter((n) => n.id !== delId),
      edges: prev.edges.filter((e) => e.from !== delId && e.to !== delId),
    }));
    setSelectedNodeId(null);
  }, [commitScene, selectedNodeId]);

  const createNodeAt = useCallback(
    (x: number, y: number, labelText: string, parentId?: string | null) => {
      const node: MindNode = {
        id: `mn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        label: labelText.trim().slice(0, 48) || `Concept ${scene.nodes.length + 1}`,
        x: clamp(x, 70, CANVAS_W - 70),
        y: clamp(y, 36, CANVAS_H - 36),
        color,
      };
      commitScene((prev) => {
        const edges =
          parentId && prev.nodes.some((n) => n.id === parentId)
            ? [...prev.edges, { id: `me_${Date.now()}_${Math.random().toString(36).slice(2, 4)}`, from: parentId, to: node.id }]
            : prev.edges;
        return { ...prev, nodes: [...prev.nodes, node], edges };
      });
      setSelectedNodeId(node.id);
      return node.id;
    },
    [color, commitScene, scene.nodes.length]
  );

  // Mind-Map + Whiteboard Keyboard Shortcuts (Ctrl+Z, Ctrl+Shift+Z, Tab child, Enter sibling, Del)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName || '';
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (!isInput) {
          e.preventDefault();
          handleUndo();
        }
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))
      ) {
        if (!isInput) {
          e.preventDefault();
          handleRedo();
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !isInput && selectedNodeId) {
        e.preventDefault();
        deleteSelectedNode();
      } else if (e.key === 'Tab' && !isInput && workspaceMode === 'mindmap' && selectedNodeId) {
        e.preventDefault();
        const sel = scene.nodes.find((n) => n.id === selectedNodeId);
        if (sel) {
          createNodeAt(sel.x + 170, sel.y + 70, `Child Concept`, sel.id);
        }
      } else if (e.key === 'Enter' && !isInput && workspaceMode === 'mindmap' && selectedNodeId) {
        e.preventDefault();
        const sel = scene.nodes.find((n) => n.id === selectedNodeId);
        if (sel) {
          const parentEdge = scene.edges.find((ed) => ed.to === sel.id);
          createNodeAt(sel.x, sel.y + 85, `Sibling Concept`, parentEdge?.from || null);
        }
      } else if (e.key === 'Escape') {
        setConnectDraft(null);
        setEditingNodeId(null);
        setSelectedNodeId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [createNodeAt, deleteSelectedNode, handleRedo, handleUndo, scene.edges, scene.nodes, selectedNodeId, workspaceMode]);

  const applyTreeLayout = () => {
    if (scene.nodes.length === 0) return;
    const inDeg = new Map<string, number>();
    scene.nodes.forEach((n) => inDeg.set(n.id, 0));
    scene.edges.forEach((e) => inDeg.set(e.to, (inDeg.get(e.to) || 0) + 1));

    const roots = scene.nodes.filter((n) => (inDeg.get(n.id) || 0) === 0);
    const startNodes = roots.length > 0 ? roots : [scene.nodes[0]];
    const levelMap = new Map<string, number>();
    const queue = startNodes.map((n) => {
      levelMap.set(n.id, 0);
      return n.id;
    });
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const curLvl = levelMap.get(cur) || 0;
      for (const e of scene.edges) {
        if (e.from === cur && !levelMap.has(e.to)) {
          levelMap.set(e.to, curLvl + 1);
          queue.push(e.to);
        }
      }
    }
    scene.nodes.forEach((n) => {
      if (!levelMap.has(n.id)) levelMap.set(n.id, 1);
    });

    const byLevel = new Map<number, MindNode[]>();
    for (const n of scene.nodes) {
      const lv = levelMap.get(n.id) || 0;
      const arr = byLevel.get(lv) || [];
      arr.push(n);
      byLevel.set(lv, arr);
    }

    const maxLv = Math.max(1, ...Array.from(byLevel.keys()));
    commitScene((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => {
        const lv = levelMap.get(n.id) || 0;
        const row = byLevel.get(lv) || [n];
        const idx = row.findIndex((x) => x.id === n.id);
        const x = ((idx + 1) / (row.length + 1)) * CANVAS_W;
        const y = 70 + (lv / maxLv) * (CANVAS_H - 140);
        return { ...n, x, y };
      }),
    }));
    ctx.showToast(isSi ? 'ගස් සැකැස්ම යොදන ලදී.' : 'Arranged nodes in Tree layout.');
  };

  const applyRadialLayout = () => {
    if (scene.nodes.length === 0) return;
    const cx = CANVAS_W / 2;
    const cy = CANVAS_H / 2;
    const rootId = selectedNodeId || scene.nodes[0].id;
    const others = scene.nodes.filter((n) => n.id !== rootId);
    const radius = clamp(others.length * 24, 130, 200);
    commitScene((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => {
        if (n.id === rootId) return { ...n, x: cx, y: cy };
        const idx = others.findIndex((o) => o.id === n.id);
        const angle = (idx / Math.max(1, others.length)) * Math.PI * 2 - Math.PI / 2;
        return {
          ...n,
          x: clamp(cx + Math.cos(angle) * radius * 1.35, 80, CANVAS_W - 80),
          y: clamp(cy + Math.sin(angle) * radius * 0.85, 48, CANVAS_H - 48),
        };
      }),
    }));
    ctx.showToast(isSi ? 'වෘත්තාකාර සැකැස්ම යොදන ලදී.' : 'Arranged nodes in Radial layout.');
  };

  const redrawCanvas = useCallback(
    (activeStroke?: StrokePath | null) => {
      const cv = canvasRef.current;
      if (!cv) return;
      const c2d = cv.getContext('2d');
      if (!c2d) return;

      c2d.clearRect(0, 0, cv.width, cv.height);

      // Subtle dot grid
      c2d.fillStyle = 'rgba(148, 163, 184, 0.22)';
      for (let gx = 20; gx < cv.width; gx += 28) {
        for (let gy = 20; gy < cv.height; gy += 28) {
          c2d.fillRect(gx, gy, 1.5, 1.5);
        }
      }

      // Draw Mind Map curved edges
      if (workspaceMode === 'mindmap' || scene.edges.length > 0) {
        c2d.save();
        c2d.strokeStyle = 'rgba(148, 163, 184, 0.6)';
        c2d.lineWidth = 2;
        for (const edge of scene.edges) {
          const a = scene.nodes.find((n) => n.id === edge.from);
          const b = scene.nodes.find((n) => n.id === edge.to);
          if (!a || !b) continue;
          const midY = (a.y + b.y) / 2;
          c2d.beginPath();
          c2d.moveTo(a.x, a.y);
          c2d.bezierCurveTo(a.x, midY, b.x, midY, b.x, b.y);
          c2d.stroke();
        }
        c2d.restore();
      }

      const allStrokes = activeStroke ? [...scene.strokes, activeStroke] : scene.strokes;
      for (const st of allStrokes) {
        if (st.points.length === 0) continue;
        c2d.save();
        c2d.lineCap = 'round';
        c2d.lineJoin = 'round';
        if (st.tool === 'eraser') {
          c2d.globalCompositeOperation = 'destination-out';
          c2d.strokeStyle = 'rgba(0,0,0,1)';
          c2d.lineWidth = st.width * 3.5;
        } else if (st.tool === 'highlighter') {
          c2d.globalAlpha = 0.34;
          c2d.strokeStyle = st.color;
          c2d.lineWidth = st.width * 4;
        } else {
          c2d.strokeStyle = st.color;
          c2d.lineWidth = st.width;
        }
        c2d.beginPath();
        st.points.forEach((pt, idx) => {
          if (idx === 0) c2d.moveTo(pt.x, pt.y);
          else c2d.lineTo(pt.x, pt.y);
        });
        if (st.points.length === 1) {
          c2d.lineTo(st.points[0].x + 0.1, st.points[0].y + 0.1);
        }
        c2d.stroke();
        c2d.restore();
      }
    },
    [scene, workspaceMode]
  );

  useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas]);

  const toStageCoords = (clientX: number, clientY: number) => {
    const cv = canvasRef.current;
    if (!cv) return { x: 0, y: 0 };
    const rect = cv.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * CANVAS_W,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * CANVAS_H,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (workspaceMode === 'mindmap') {
      setSelectedNodeId(null);
      setEditingNodeId(null);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toStageCoords(e.clientX, e.clientY);
    drawingStrokeRef.current = {
      id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      tool: drawTool,
      color,
      width: strokeWidth,
      points: [pt],
    };
    redrawCanvas(drawingStrokeRef.current);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingStrokeRef.current) return;
    const pt = toStageCoords(e.clientX, e.clientY);
    drawingStrokeRef.current.points.push(pt);
    redrawCanvas(drawingStrokeRef.current);
  };

  const handleCanvasPointerUp = () => {
    const finished = drawingStrokeRef.current;
    if (!finished) return;
    drawingStrokeRef.current = null;
    commitScene((prev) => ({
      ...prev,
      strokes: [...prev.strokes, finished],
    }));
  };

  const exportPng = () => {
    const cv = canvasRef.current;
    if (!cv) return;
    const out = document.createElement('canvas');
    out.width = cv.width;
    out.height = cv.height;
    const octx = out.getContext('2d');
    if (!octx) return;
    octx.fillStyle = '#0f172a';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(cv, 0, 0);
    octx.font = '600 13px sans-serif';
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    for (const n of scene.nodes) {
      const w = Math.max(110, n.label.length * 8 + 24);
      octx.fillStyle = '#1e293b';
      octx.strokeStyle = n.color;
      octx.lineWidth = 2;
      octx.fillRect(n.x - w / 2, n.y - 18, w, 36);
      octx.strokeRect(n.x - w / 2, n.y - 18, w, 36);
      octx.fillStyle = '#f8fafc';
      octx.fillText(n.label, n.x, n.y);
    }
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = `tantra-nous-mindmap-${Date.now()}.png`;
    a.click();
    ctx.showToast(isSi ? 'කැන්වස් රූපය නිර්යාත කරන ලදී.' : 'Exported canvas PNG.');
  };

  const selectedNode = scene.nodes.find((n) => n.id === selectedNodeId) || null;
  const linkedFormula = selectedNode?.linkedFormulaId
    ? allFormulas.find((f) => f.id === selectedNode.linkedFormulaId) || null
    : null;
  const linkedCard = selectedNode?.linkedCardId
    ? allFsrsCards.find((c) => c.id === selectedNode.linkedCardId) || null
    : null;

  const connectFromNode = connectDraft
    ? scene.nodes.find((n) => n.id === connectDraft.fromId) || null
    : null;

  return (
    <div className="space-y-4">
      <section className="glass-panel rounded-2xl p-4 space-y-3">
        {/* Clean Mode Switcher: Mind Map vs Whiteboard */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="glass-subtle inline-flex items-center gap-1 rounded-xl p-1 text-xs">
            <button
              type="button"
              onClick={() => setWorkspaceMode('mindmap')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold whitespace-nowrap transition-colors ${
                workspaceMode === 'mindmap'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-b-2 border-[var(--accent-primary)]'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              {isSi ? 'සංකල්ප සිතියම' : 'Mind Map'}
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('whiteboard')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold whitespace-nowrap transition-colors ${
                workspaceMode === 'whiteboard'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-b-2 border-[var(--accent-primary)]'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <PenTool className="h-3.5 w-3.5" />
              {t('tool.whiteboard.title')}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={isSi ? `වර්ණය තෝරන්න ${c}` : `Select color ${c}`}
                onClick={() => setColor(c)}
                className={`h-5 w-5 rounded-full border-2 transition-transform ${
                  color.toLowerCase() === c.toLowerCase()
                    ? 'scale-125 border-white ring-2 ring-[var(--accent-primary)]'
                    : 'border-white/30 hover:scale-110'
                }`}
                style={{ backgroundColor: c }}
                title={c}
              />
            ))}
            <label
              title={isSi ? 'අභිරුචි වර්ණය' : 'Custom color'}
              className="relative ml-0.5 flex h-5 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-white/40 transition-transform hover:scale-110"
              style={{
                background:
                  'conic-gradient(from 0deg, #f43f5e, #f59e0b, #10b981, #38bdf8, #8b5cf6, #ec4899, #f43f5e)',
              }}
            >
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                aria-label={isSi ? 'අභිරුචි වර්ණය' : 'Custom color picker'}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </label>
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              title={isSi ? 'ආපසු හරවන්න' : 'Undo (Ctrl+Z)'}
              className="glass-subtle rounded-lg p-1.5 text-slate-700 hover:brightness-110 disabled:opacity-40 dark:text-slate-200"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              title={isSi ? 'යළි කරන්න' : 'Redo (Ctrl+Y / Ctrl+Shift+Z)'}
              className="glass-subtle rounded-lg p-1.5 text-slate-700 hover:brightness-110 disabled:opacity-40 dark:text-slate-200"
            >
              <Redo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={exportPng}
              title={isSi ? 'රූපය බාගන්න' : 'Download PNG'}
              className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              {isSi ? 'රූපය' : 'PNG'}
            </button>
            <button
              type="button"
              onClick={() => {
                commitScene((prev) =>
                  workspaceMode === 'whiteboard'
                    ? { ...prev, strokes: [] }
                    : { ...prev, nodes: [], edges: [] }
                );
                setSelectedNodeId(null);
              }}
              className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:brightness-110 dark:text-rose-400 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {workspaceMode === 'whiteboard'
                ? isSi
                  ? 'තීන්ත මකන්න'
                  : 'Clear Ink'
                : isSi
                  ? 'සියලු ගැට මකන්න'
                  : 'Clear Nodes'}
            </button>
          </div>
        </div>

        {workspaceMode === 'whiteboard' ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/60 pt-3 dark:border-white/10">
            {(
              [
                ['pen', isSi ? 'පෑන' : 'Pen', PenTool],
                ['highlighter', isSi ? 'විශේෂකය' : 'Highlight', Highlighter],
                ['eraser', isSi ? 'මකනය' : 'Eraser', Eraser],
              ] as Array<[DrawTool, string, React.ComponentType<{ className?: string }>]>
            ).map(([m, label, Icon]) => (
              <button
                key={m}
                type="button"
                onClick={() => setDrawTool(m)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  drawTool === m
                    ? 'accent-btn'
                    : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
            <AppSelect
              value={String(strokeWidth)}
              onValueChange={(val) => setStrokeWidth(Number(val))}
              ariaLabel={isSi ? 'රේඛා ඝනකම' : 'Stroke size'}
              className="font-mono"
              options={[
                { value: '2', label: isSi ? 'සිහින් (2)' : 'Thin (2px)' },
                { value: '3', label: isSi ? 'මධ්‍යම (3)' : 'Med (3px)' },
                { value: '6', label: isSi ? 'ඝන (6)' : 'Thick (6px)' },
              ]}
            />
          </div>
        ) : (
          <div className="space-y-2 border-t border-slate-200/60 pt-3 dark:border-white/10">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const sel = scene.nodes.find((n) => n.id === selectedNodeId);
                createNodeAt(
                  sel ? sel.x + 150 : 200 + ((scene.nodes.length * 83) % 520),
                  sel ? sel.y + 60 : 120 + ((scene.nodes.length * 53) % 240),
                  newNodeLabel,
                  selectedNodeId
                );
                setNewNodeLabel('');
              }}
              className="row-wrap"
            >
              <input
                type="text"
                value={newNodeLabel}
                onChange={(e) => setNewNodeLabel(e.target.value)}
                placeholder={
                  isSi
                    ? 'ගැට නාමය (හෝ කැන්වසය දෙවරක් ක්ලික් කරන්න)...'
                    : 'Node label (or double-click canvas)...'
                }
                className="min-w-44 flex-1 rounded-lg border border-slate-300/70 bg-white/80 px-3 py-1.5 text-xs text-slate-900 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
              />
              <button
                type="submit"
                className="accent-btn inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                {selectedNodeId
                  ? isSi
                    ? 'අනු ගැටයක් එක් කරන්න'
                    : 'Add Child'
                  : isSi
                    ? 'ගැටයක් එක් කරන්න'
                    : 'Add Node'}
              </button>
              <button
                type="button"
                onClick={applyTreeLayout}
                className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                {isSi ? 'ගස් සැකැස්ම' : 'Tree'}
              </button>
              <button
                type="button"
                onClick={applyRadialLayout}
                className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap"
              >
                <Network className="h-3.5 w-3.5" />
                {isSi ? 'වෘත්තාකාර සැකැස්ම' : 'Radial'}
              </button>
              {selectedNode && (
                <button
                  type="button"
                  onClick={deleteSelectedNode}
                  className="glass-subtle rounded-lg px-2.5 py-1.5 text-xs text-rose-500 whitespace-nowrap"
                >
                  {t('common.delete')}
                </button>
              )}
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                {isSi
                  ? 'දෙවරක් ක්ලික් කිරීම: නව ගැටයක් · ● ඇදීම: සම්බන්ධ කරන්න · පෙර/පසු: අනු/සම ගැට'
                  : 'Double-click canvas: add node · Drag ● handle: connect · Tab: child · Enter: sibling · Ctrl+Z: undo'}
              </span>
              <span className="font-mono">
                <span className="text-emerald-400">● {isSi ? 'නැවුම්' : 'Fresh'}</span> ·{' '}
                <span className="text-amber-400">● {isSi ? 'මැකෙමින්' : 'Fading'}</span> ·{' '}
                <span className="text-rose-400">● {isSi ? 'නියමිතයි' : 'Due'}</span>
              </span>
            </div>
          </div>
        )}

        {selectedNode && workspaceMode === 'mindmap' && (
          <div className="glass-subtle rounded-xl p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {isSi ? `ගැටය: ${selectedNode.label}` : `Node: ${selectedNode.label}`}
              </span>
              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
              <div className="space-y-1">
                <span className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <BookOpen className="h-3 w-3" />{' '}
                  {isSi ? 'සූත්‍ර කාඩ්පත සම්බන්ධ කරන්න' : 'Link Formula Card'}
                </span>
                <AppSelect
                  value={selectedNode.linkedFormulaId || ''}
                  onValueChange={(val) => {
                    const fId = val || undefined;
                    commitScene((prev) => ({
                      ...prev,
                      nodes: prev.nodes.map((n) =>
                        n.id === selectedNode.id ? { ...n, linkedFormulaId: fId } : n
                      ),
                    }));
                  }}
                  ariaLabel={isSi ? 'සූත්‍ර කාඩ්පත සම්බන්ධ කරන්න' : 'Link Formula Card'}
                  className="w-full"
                  options={[
                    { value: '', label: t('common.none') },
                    ...allFormulas.map((f) => ({
                      value: f.id,
                      label: `${getSubjectLabelI18n(f.subject, lang, f.subject)}: ${f.title}`,
                    })),
                  ]}
                />
              </div>

              <div className="space-y-1">
                <span className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <Layers className="h-3 w-3" />{' '}
                  {isSi
                    ? 'මතක කාඩ්පත සම්බන්ධ කරන්න (මතක වළල්ල)'
                    : 'Link FSRS Card (retrievability ring)'}
                </span>
                <AppSelect
                  value={selectedNode.linkedCardId || ''}
                  onValueChange={(val) => {
                    const cId = val || undefined;
                    commitScene((prev) => ({
                      ...prev,
                      nodes: prev.nodes.map((n) =>
                        n.id === selectedNode.id ? { ...n, linkedCardId: cId } : n
                      ),
                    }));
                  }}
                  ariaLabel={isSi ? 'මතක කාඩ්පත සම්බන්ධ කරන්න' : 'Link FSRS Card'}
                  className="w-full"
                  options={[
                    { value: '', label: t('common.none') },
                    ...allFsrsCards.map((c) => ({
                      value: c.id,
                      label: `${getSubjectLabelI18n(c.subject, lang, c.subject)}: ${c.front.slice(0, 44)}`,
                    })),
                  ]}
                />
              </div>
            </div>

            {(linkedFormula || linkedCard) && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 border-t border-white/10 pt-2 text-xs">
                {linkedFormula && (
                  <div className="glass-panel rounded-lg p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {linkedFormula.title}
                      </span>
                      {ctx.onNavigateTool && (
                        <button
                          type="button"
                          onClick={() => ctx.onNavigateTool?.('formula_sheet')}
                          className="accent-text font-medium hover:underline whitespace-nowrap"
                        >
                          {isSi ? 'සූත්‍ර විවෘත කරන්න' : 'Open Formulas'}
                        </button>
                      )}
                    </div>
                    <div className="overflow-x-auto text-slate-700 dark:text-slate-200">
                      <MathText text={linkedFormula.latex || `$$${linkedFormula.formula}$$`} />
                    </div>
                  </div>
                )}
                {linkedCard && (
                  <div className="glass-panel rounded-lg p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {isSi
                          ? `${getSubjectLabelI18n(linkedCard.subject, lang, linkedCard.subject)} මතක කාඩ්පත`
                          : `${linkedCard.subject} FSRS Card`}
                      </span>
                      {ctx.onNavigateTool && (
                        <button
                          type="button"
                          onClick={() => ctx.onNavigateTool?.('practice_lab')}
                          className="accent-text font-medium hover:underline whitespace-nowrap"
                        >
                          {isSi ? 'පුහුණු වන්න' : 'Review'}
                        </button>
                      )}
                    </div>
                    <div className="text-slate-700 dark:text-slate-200">
                      <MathText text={linkedCard.front} />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Canvas Stage */}
      <section className="glass-panel relative overflow-hidden rounded-2xl border border-slate-300/60 bg-slate-950 dark:border-white/15">
        <div
          ref={stageRef}
          className="relative aspect-[16/9] min-h-[420px] w-full select-none"
          onDoubleClick={(e) => {
            if (workspaceMode !== 'mindmap') return;
            const pt = toStageCoords(e.clientX, e.clientY);
            createNodeAt(
              pt.x,
              pt.y,
              isSi ? `සංකල්පය ${scene.nodes.length + 1}` : `Concept ${scene.nodes.length + 1}`,
              selectedNodeId
            );
          }}
          onPointerMove={(e) => {
            if (connectDraft) {
              const pt = toStageCoords(e.clientX, e.clientY);
              setConnectDraft((d) => (d ? { ...d, toX: pt.x, toY: pt.y } : null));
              return;
            }
            if (!draggingNodeRef.current) return;
            const pt = toStageCoords(e.clientX, e.clientY);
            const dragId = draggingNodeRef.current.id;
            draggingNodeRef.current.moved = true;
            setScene((prev) => ({
              ...prev,
              nodes: prev.nodes.map((n) =>
                n.id === dragId
                  ? {
                      ...n,
                      x: clamp(pt.x, 60, CANVAS_W - 60),
                      y: clamp(pt.y, 30, CANVAS_H - 30),
                    }
                  : n
              ),
            }));
          }}
          onPointerUp={(e) => {
            if (connectDraft) {
              const pt = toStageCoords(e.clientX, e.clientY);
              // Hit test target node near release coordinate
              const target = scene.nodes.find(
                (n) =>
                  n.id !== connectDraft.fromId &&
                  Math.abs(n.x - pt.x) < 75 &&
                  Math.abs(n.y - pt.y) < 34
              );
              if (target) {
                commitScene((prev) => ({
                  ...prev,
                  edges: prev.edges.some(
                    (ed) =>
                      (ed.from === connectDraft.fromId && ed.to === target.id) ||
                      (ed.from === target.id && ed.to === connectDraft.fromId)
                  )
                    ? prev.edges
                    : [...prev.edges, { id: `me_${Date.now()}`, from: connectDraft.fromId, to: target.id }],
                }));
              }
              setConnectDraft(null);
            }
            if (draggingNodeRef.current) {
              const { moved, originScene } = draggingNodeRef.current;
              draggingNodeRef.current = null;
              if (moved) {
                setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), originScene]);
                setRedoStack([]);
              }
            }
          }}
        >
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            className={`h-full w-full touch-none ${
              workspaceMode === 'mindmap' ? 'cursor-default' : 'cursor-crosshair'
            }`}
          />

          {/* Live wire preview when dragging from a connector handle */}
          {connectFromNode && connectDraft && (
            <svg
              viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <line
                x1={connectFromNode.x}
                y1={connectFromNode.y}
                x2={connectDraft.toX}
                y2={connectDraft.toY}
                stroke="var(--accent-primary)"
                strokeWidth="3"
                strokeDasharray="6 4"
              />
            </svg>
          )}

          {/* Mind Map Nodes */}
          {scene.nodes.map((node) => {
            const isSel = selectedNodeId === node.id;
            const isEditing = editingNodeId === node.id;
            const card = node.linkedCardId
              ? allFsrsCards.find((c) => c.id === node.linkedCardId) || null
              : null;
            const ret = card ? getCardRetrievability(card) : null;
            const vis = getRetrievabilityVisual(ret, isSi);
            const borderColor = vis.borderColor || node.color;
            return (
              <div
                key={node.id}
                role="button"
                tabIndex={0}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingNodeId(node.id);
                  setEditingLabel(node.label);
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setSelectedNodeId(node.id);
                  if (workspaceMode === 'mindmap' && !isEditing) {
                    draggingNodeRef.current = {
                      id: node.id,
                      moved: false,
                      originScene: cloneScene(scene),
                    };
                  }
                }}
                style={{
                  left: `${(node.x / CANVAS_W) * 100}%`,
                  top: `${(node.y / CANVAS_H) * 100}%`,
                  borderColor,
                }}
                className={`group absolute -translate-x-1/2 -translate-y-1/2 rounded-xl border-2 bg-slate-900/92 px-3 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur-md transition-shadow ${
                  workspaceMode === 'mindmap' ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-auto'
                } ${isSel ? 'ring-2 ring-white/80' : ''}`}
              >
                {isEditing ? (
                  <input
                    autoFocus
                    type="text"
                    value={editingLabel}
                    onChange={(e) => setEditingLabel(e.target.value)}
                    onBlur={() => {
                      commitScene((prev) => ({
                        ...prev,
                        nodes: prev.nodes.map((n) =>
                          n.id === node.id ? { ...n, label: editingLabel.trim() || n.label } : n
                        ),
                      }));
                      setEditingNodeId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                    className="w-32 rounded bg-slate-950 px-1.5 py-0.5 text-xs text-white outline-none"
                  />
                ) : (
                  <div className="whitespace-nowrap">{node.label}</div>
                )}
                {(node.linkedCardId || node.linkedFormulaId) && (
                  <div className={`mt-0.5 font-mono text-[10px] font-medium whitespace-nowrap ${vis.badgeCls}`}>
                    {node.linkedCardId ? vis.badgeText : isSi ? 'සූත්‍රය සම්බන්ධයි' : 'Formula linked'}
                  </div>
                )}
                {/* Drag-to-connect Handle */}
                {workspaceMode === 'mindmap' && (
                  <span
                    title={isSi ? 'සම්බන්ධ කිරීමට වෙනත් ගැටයකට අදින්න' : 'Drag to another node to connect'}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const pt = toStageCoords(e.clientX, e.clientY);
                      setConnectDraft({ fromId: node.id, toX: pt.x, toY: pt.y });
                    }}
                    className="absolute -right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 cursor-crosshair rounded-full border-2 border-slate-950 bg-[var(--accent-primary)] opacity-80 transition-opacity group-hover:opacity-100"
                  />
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export const whiteboardToolPlugin: ToolPlugin = {
  id: 'whiteboard',
  name: 'Mind Map & Whiteboard',
  shortName: 'Mind Map',
  subtitle: 'Nodes, auto-layout & canvas',
  description:
    'Dual Mind Map (double-click to add, drag connector handles, Tree/Radial auto-layout, FSRS retrievability rings, Tab/Enter shortcuts) and Freehand Whiteboard with Undo/Redo and PNG export.',
  category: 'creative',
  icon: GitBranch,
  defaultEnabled: false,
  experimental: true,
  getStatus: () => ({
    label: 'Canvas',
    active: false,
  }),
  render: (ctx) => <WhiteboardPanel ctx={ctx} />,
};
