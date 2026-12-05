import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Film,
  FolderOpen,
  Monitor,
  Play,
  Plus,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { motion } from 'motion/react';
import type {
  UiAppearanceSettings,
  VideoWallpaperItem,
  WallpaperId,
} from '../../types.ts';
import { WALLPAPERS, getWallpaperMetaI18n } from '../../lib/themes.ts';
import {
  clearAllLocalVideos,
  deleteLocalVideo,
  extractVideoFilesFromDrop,
  saveLocalVideoFiles,
} from '../../lib/videoStore.ts';
import { useI18n } from '../../hooks/useI18n.ts';

interface SettingsWallpapersSectionProps {
  appearance: UiAppearanceSettings;
  onUpdateAppearance: (patch: Partial<UiAppearanceSettings>) => void;
}

export const SettingsWallpapersSection: React.FC<SettingsWallpapersSectionProps> = ({
  appearance,
  onUpdateAppearance,
}) => {
  const { lang, t } = useI18n();
  const isSi = lang === 'si';

  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [videoNameInput, setVideoNameInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [replaceOnFolder, setReplaceOnFolder] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const playlist = appearance.videoPlaylist || [];
  const electronVideoFs =
    typeof window !== 'undefined'
      ? (
          window as unknown as {
            electronFs?: {
              pickVideoFiles?: () => Promise<Array<{ path: string; name: string }>>;
              pickVideoDirectory?: () => Promise<Array<{ path: string; name: string }>>;
            };
          }
        ).electronFs
      : undefined;
  const hasElectronVideoPicker = Boolean(
    electronVideoFs?.pickVideoFiles && electronVideoFs?.pickVideoDirectory
  );

  useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.setAttribute('webkitdirectory', '');
      folderInputRef.current.setAttribute('directory', '');
    }
  }, []);

  const dedupePlaylistById = (items: VideoWallpaperItem[]): VideoWallpaperItem[] => {
    const seen = new Set<string>();
    const out: VideoWallpaperItem[] = [];
    for (const item of items) {
      if (!item?.id || seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
    return out;
  };

  const handlePickElectronVideos = async (mode: 'files' | 'folder') => {
    if (!electronVideoFs) return;
    setUploading(true);
    try {
      const picked =
        mode === 'folder'
          ? await electronVideoFs.pickVideoDirectory?.()
          : await electronVideoFs.pickVideoFiles?.();
      if (!picked || picked.length === 0) return;

      const replaceExisting = mode === 'folder' && replaceOnFolder;
      const res = await fetch('/api/wallpapers/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          files: picked.map((f) => ({ filePath: f.path, name: f.name })),
          replaceExisting,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { items?: VideoWallpaperItem[] };
      const added = Array.isArray(data.items) ? data.items : [];
      if (added.length > 0) {
        if (replaceExisting) {
          await clearAllLocalVideos();
        }
        const nextPlaylist = dedupePlaylistById(replaceExisting ? added : [...playlist, ...added]);
        onUpdateAppearance({
          wallpaperId: 'video',
          solidMode: false,
          videoPlaylist: nextPlaylist,
          activeVideoId: replaceExisting
            ? added[0].id
            : appearance.activeVideoId || added[0].id,
        });
      }
    } finally {
      setUploading(false);
    }
  };

  const handleUploadFiles = async (files: FileList | File[] | null, replaceExisting = false) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      if (replaceExisting) {
        await clearAllLocalVideos();
      }
      const added = await saveLocalVideoFiles(files);
      if (added.length > 0) {
        const nextPlaylist = dedupePlaylistById(replaceExisting ? added : [...playlist, ...added]);
        onUpdateAppearance({
          wallpaperId: 'video',
          solidMode: false,
          videoPlaylist: nextPlaylist,
          activeVideoId: replaceExisting
            ? added[0].id
            : appearance.activeVideoId || added[0].id,
        });
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (folderInputRef.current) folderInputRef.current.value = '';
    }
  };

  const handleAddVideoUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const url = videoUrlInput.trim();
    if (!url) return;
    const rawName =
      videoNameInput.trim() ||
      url.split('/').pop()?.split('?')[0]?.replace(/\.[^.]+$/, '') ||
      `${isSi ? 'වීඩියෝව' : 'Video'} ${playlist.length + 1}`;
    const item: VideoWallpaperItem = {
      id: `uvid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name: rawName.slice(0, 48),
      source: 'url',
      url,
      addedAt: Date.now(),
    };
    const nextPlaylist = [...playlist, item];
    onUpdateAppearance({
      wallpaperId: 'video',
      solidMode: false,
      videoPlaylist: nextPlaylist,
      activeVideoId: appearance.activeVideoId || item.id,
    });
    setVideoUrlInput('');
    setVideoNameInput('');
  };

  const handleRemoveVideo = async (item: VideoWallpaperItem) => {
    if (item.source === 'local') {
      if (item.filePath || item.url?.startsWith('/api/wallpapers/stream')) {
        await fetch(`/api/wallpapers?id=${encodeURIComponent(item.id)}`, { method: 'DELETE' }).catch(() => undefined);
      } else {
        await deleteLocalVideo(item.id);
      }
    }
    const nextPlaylist = playlist.filter((v) => v.id !== item.id);
    const nextActive =
      appearance.activeVideoId === item.id ? nextPlaylist[0]?.id || '' : appearance.activeVideoId;
    onUpdateAppearance({
      videoPlaylist: nextPlaylist,
      activeVideoId: nextActive,
    });
  };

  const handleClearPlaylist = async () => {
    await Promise.all([
      clearAllLocalVideos(),
      fetch('/api/wallpapers?all=1', { method: 'DELETE' }).catch(() => undefined),
    ]);
    onUpdateAppearance({
      videoPlaylist: [],
      activeVideoId: '',
    });
  };

  return (
    <>
      {/* Live Video Wallpaper Studio */}
      <div className="space-y-4">
        <div className="row-between">
          <div className="section-heading">
            <Film className="h-4 w-4 accent-text" />
            <span>
              {isSi
                ? `සජීවී වීඩියෝ (${playlist.length})`
                : `Live Video (${playlist.length})`}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onUpdateAppearance({
                  wallpaperId: 'video',
                  solidMode: false,
                })
              }
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                appearance.wallpaperId === 'video' && !appearance.solidMode
                  ? 'accent-btn'
                  : 'glass-subtle text-slate-700 hover:brightness-110 dark:text-slate-200'
              }`}
            >
              {appearance.wallpaperId === 'video'
                ? isSi
                  ? 'වීඩියෝව සක්‍රීයයි'
                  : 'Video Active'
                : isSi
                  ? 'වීඩියෝ පසුබිම සක්‍රීය කරන්න'
                  : 'Enable Video Backdrop'}
            </button>
          </div>
        </div>

        {/* Upload Dropzone + Folder & File Selectors */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={async (e) => {
            e.preventDefault();
            setDragOver(false);
            const extracted = await extractVideoFilesFromDrop(e.dataTransfer);
            await handleUploadFiles(extracted, false);
          }}
          className={`rounded-xl border border-dashed p-4 transition-colors ${
            dragOver
              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
              : 'border-slate-300/80 dark:border-white/15'
          }`}
        >
          <input
            ref={folderInputRef}
            type="file"
            accept="video/*,.mp4,.webm,.mov,.m4v,.ogv"
            multiple
            onChange={(e) => handleUploadFiles(e.target.files, replaceOnFolder)}
            className="hidden"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,.mp4,.webm,.mov,.m4v,.ogv"
            multiple
            onChange={(e) => handleUploadFiles(e.target.files, false)}
            className="hidden"
          />
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
            <div className="text-center sm:text-left">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {isSi
                  ? 'වීඩියෝ ගොනු කළඹක් තෝරන්න (හෝ ගොනු මෙහි ඇද දමන්න)'
                  : 'Select a Video Folder (or drop folder / files here)'}
              </div>
              <div className="muted-xs mt-0.5">
                {hasElectronVideoPicker
                  ? isSi
                    ? 'ඔබගේ තැටියෙන් MP4, WebM, MOV වීඩියෝ සෘජුවම ප්‍රවාහනය කරයි (අමතර ගබඩා ඉඩක් නොගනී)'
                    : 'Streams MP4, WebM, MOV videos directly from disk without copying into browser storage'
                  : isSi
                    ? 'ඔබගේ කළඹේ ඇති සියලුම වීඩියෝ ගොනු දේශීය බ්‍රවුසර ගබඩාවට පූරණය කරයි'
                    : 'Loads all MP4, WebM, MOV videos from your folder into local browser storage'}
              </div>
              <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={replaceOnFolder}
                  onChange={(e) => setReplaceOnFolder(e.target.checked)}
                  className="accent-[var(--accent-primary)]"
                />
                <span>
                  {isSi
                    ? 'කළඹක් තෝරන විට වත්මන් ධාවන ලැයිස්තුව ප්‍රතිස්ථාපනය කරන්න'
                    : 'Replace current playlist when picking a folder'}
                </span>
              </label>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  if (hasElectronVideoPicker) {
                    void handlePickElectronVideos('folder');
                  } else {
                    folderInputRef.current?.click();
                  }
                }}
                className="accent-btn inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                {uploading
                  ? isSi
                    ? 'පරිලෝකනය වෙමින්...'
                    : 'Scanning...'
                  : isSi
                    ? 'කළඹ තෝරන්න'
                    : 'Select Folder'}
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  if (hasElectronVideoPicker) {
                    void handlePickElectronVideos('files');
                  } else {
                    fileInputRef.current?.click();
                  }
                }}
                className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100 whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5" />
                {isSi ? 'ගොනු' : 'Files'}
              </button>
            </div>
          </div>
        </div>

        {/* Add Remote Video URL */}
        <form onSubmit={handleAddVideoUrl} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="url"
            value={videoUrlInput}
            onChange={(e) => setVideoUrlInput(e.target.value)}
            placeholder={
              isSi
                ? 'සෘජු වීඩියෝ සබැඳිය ඇතුළත් කරන්න'
                : 'Direct video URL (https://.../background.mp4)'
            }
            className="glass-subtle flex-1 rounded-lg px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <input
            type="text"
            value={videoNameInput}
            onChange={(e) => setVideoNameInput(e.target.value)}
            placeholder={isSi ? 'නාමය (විකල්ප)' : 'Label (optional)'}
            className="glass-subtle sm:w-36 rounded-lg px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <button
            type="submit"
            className="glass-subtle inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 hover:brightness-110 dark:text-slate-100 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            {isSi ? 'සබැඳිය එක් කරන්න' : 'Add URL'}
          </button>
        </form>

        {/* Playback & Rotation Controls */}
        <div className="glass-subtle space-y-4 rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-200/60 p-1 dark:bg-slate-950/60">
              {(
                [
                  ['rotate', isSi ? 'ලැයිස්තුව මාරු කරන්න' : 'Rotate Playlist'],
                  ['single', isSi ? 'තනි පුනරාවර්තනය' : 'Single Loop'],
                ] as const
              ).map(([modeKey, modeLbl]) => {
                const active =
                  modeKey === 'single'
                    ? appearance.videoMode === 'single'
                    : appearance.videoMode !== 'single';
                return (
                  <button
                    key={modeKey}
                    type="button"
                    onClick={() => onUpdateAppearance({ videoMode: modeKey })}
                    className={`relative rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus:outline-none whitespace-nowrap ${
                      active
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={appearance.animations === 'reduced' ? undefined : 'settings-video-mode-pill'}
                        className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-white/15"
                      />
                    )}
                    <span className="relative z-10">{modeLbl}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={playlist.length <= 1}
                onClick={() => window.dispatchEvent(new CustomEvent('learnos:video-prev'))}
                title={isSi ? 'පෙර වීඩියෝව' : 'Previous video'}
                className="glass-subtle rounded-lg p-1.5 text-slate-700 hover:brightness-110 disabled:opacity-40 dark:text-slate-200"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={playlist.length <= 1}
                onClick={() => window.dispatchEvent(new CustomEvent('learnos:video-next'))}
                title={isSi ? 'ඊළඟ වීඩියෝව' : 'Next video'}
                className="glass-subtle rounded-lg p-1.5 text-slate-700 hover:brightness-110 disabled:opacity-40 dark:text-slate-200"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onUpdateAppearance({ videoShuffle: !appearance.videoShuffle })}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  appearance.videoShuffle
                    ? 'accent-btn'
                    : 'glass-subtle text-slate-700 dark:text-slate-200'
                }`}
              >
                <Shuffle className="h-3.5 w-3.5" />
                {isSi ? 'අහඹු ලෙස' : 'Shuffle'}
              </button>
              <button
                type="button"
                onClick={() => onUpdateAppearance({ videoMuted: !(appearance.videoMuted !== false) })}
                className="glass-subtle inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                {appearance.videoMuted !== false ? (
                  <>
                    <VolumeX className="h-3.5 w-3.5" />
                    {isSi ? 'නිහඬයි' : 'Muted'}
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    {isSi ? 'ශබ්දය සක්‍රීයයි' : 'Sound On'}
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Rotation Interval / Mode */}
          {appearance.videoMode !== 'single' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/50 pt-3 dark:border-white/10">
              <span className="field-label">
                {isSi ? 'වීඩියෝව මාරු කරන්න:' : 'Switch Video:'}
              </span>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => onUpdateAppearance({ videoRotateOnEnd: true })}
                  className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                    appearance.videoRotateOnEnd
                      ? 'accent-btn'
                      : 'glass-subtle text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {isSi ? 'අවසන් වූ විට' : 'On End'}
                </button>
                {[15, 30, 45, 60, 120, 300].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() =>
                      onUpdateAppearance({ videoRotateOnEnd: false, videoRotateSec: sec })
                    }
                    className={`rounded px-2 py-1 font-mono text-xs tabular-nums whitespace-nowrap ${
                      !appearance.videoRotateOnEnd && (appearance.videoRotateSec || 45) === sec
                        ? 'accent-btn'
                        : 'glass-subtle text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {sec >= 60
                      ? `${sec / 60}${t('common.minutesShort')}`
                      : `${sec}${t('common.secondsShort')}`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Playback Speed + Audio Volume + Video Dimming + Video Blur */}
          <div className="grid grid-cols-1 gap-3 border-t border-slate-200/50 pt-3 dark:border-white/10 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>{isSi ? 'ධාවන වේගය' : 'Playback Speed'}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {appearance.videoPlaybackRate || 1}×
                </span>
              </div>
              <div className="mt-1.5 flex gap-1">
                {[0.5, 0.75, 1, 1.25, 1.5].map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => onUpdateAppearance({ videoPlaybackRate: rate })}
                    className={`flex-1 rounded py-1 font-mono text-xs tabular-nums ${
                      (appearance.videoPlaybackRate || 1) === rate
                        ? 'accent-btn'
                        : 'glass-subtle text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {rate}×
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>{isSi ? 'වීඩියෝ හඬ' : 'Video Volume'}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {appearance.videoMuted !== false
                    ? isSi
                      ? 'නිහඬයි'
                      : 'Muted'
                    : `${appearance.videoVolume ?? 50}%`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                disabled={appearance.videoMuted !== false}
                value={appearance.videoVolume ?? 50}
                onChange={(e) => onUpdateAppearance({ videoVolume: Number(e.target.value) })}
                className="mt-2.5 w-full accent-[var(--accent-primary)] disabled:opacity-40"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>{isSi ? 'වීඩියෝ අඳුරු ආවරණය' : 'Video Dimming Scrim'}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {appearance.videoDimming ?? 35}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={85}
                step={5}
                value={appearance.videoDimming ?? 35}
                onChange={(e) => onUpdateAppearance({ videoDimming: Number(e.target.value) })}
                className="mt-2 w-full accent-[var(--accent-primary)]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>{isSi ? 'පසුබිම් වීඩියෝ බොඳවීම' : 'Background Video Blur'}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {appearance.videoBlur ?? 0} {isSi ? 'පික්සල්' : 'px'}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={16}
                step={1}
                value={appearance.videoBlur ?? 0}
                onChange={(e) => onUpdateAppearance({ videoBlur: Number(e.target.value) })}
                className="mt-2 w-full accent-[var(--accent-primary)]"
              />
            </div>
          </div>
        </div>

        {/* Video Playlist Items */}
        {playlist.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>
                {isSi
                  ? 'ධාවන ලැයිස්තුව — වහාම වාදනය කිරීමට වීඩියෝවක් මත ක්ලික් කරන්න'
                  : 'Playlist Queue — click any video to play immediately'}
              </span>
              <button
                type="button"
                onClick={handleClearPlaylist}
                className="text-rose-500 hover:underline whitespace-nowrap"
              >
                {isSi ? 'සියල්ල මකන්න' : 'Clear All'}
              </button>
            </div>
            <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
              {playlist.map((vid, idx) => {
                const isActive = appearance.activeVideoId === vid.id;
                return (
                  <div
                    key={vid.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                      isActive
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'glass-subtle'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateAppearance({
                          wallpaperId: 'video',
                          solidMode: false,
                          activeVideoId: vid.id,
                        })
                      }
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <Play className="accent-text h-3.5 w-3.5 shrink-0" />
                      <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {idx + 1}. {vid.name}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        ·{' '}
                        {vid.source === 'local'
                          ? isSi
                            ? 'දේශීය'
                            : 'Local'
                          : isSi
                            ? 'සබැඳිය'
                            : 'URL'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveVideo(vid)}
                      aria-label={isSi ? `${vid.name} ඉවත් කරන්න` : `Remove ${vid.name}`}
                      className="rounded p-1 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Built-in Animated Wallpapers + Custom Image */}
      <div className="border-t border-slate-200/60 pt-5 dark:border-white/10">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          <Monitor className="h-4 w-4 accent-text" />
          <span>{isSi ? 'පසුබිම' : 'Background'}</span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {WALLPAPERS.map((w) => {
            const active = appearance.wallpaperId === w.id;
            const meta = getWallpaperMetaI18n(w.id, lang);
            return (
              <button
                key={w.id}
                type="button"
                onClick={() =>
                  onUpdateAppearance({
                    wallpaperId: w.id as WallpaperId,
                    solidMode: w.id === 'solid',
                  })
                }
                className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                    : 'glass-subtle hover:brightness-110'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {meta.name}
                  </span>
                  {active && <Check className="accent-text h-3.5 w-3.5 shrink-0" />}
                </div>
                <p className="muted-xs mt-1">
                  {meta.description}
                </p>
              </button>
            );
          })}
        </div>

        <div className="mt-4">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            {isSi
              ? 'ස්ථිර පසුබිම් රූප සබැඳිය (සජීවී වීඩියෝ නොමැති විට භාවිත වේ)'
              : 'Static Background Image URL (used when not in Live Video mode)'}
            <div className="mt-1.5 flex gap-2">
              <input
                type="url"
                value={appearance.customWallpaperUrl || ''}
                onChange={(e) => onUpdateAppearance({ customWallpaperUrl: e.target.value })}
                placeholder={
                  isSi
                    ? 'https://example.com/pashubima.jpg'
                    : 'https://example.com/wallpaper.jpg'
                }
                className="glass-subtle flex-1 rounded-lg px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
              />
              {appearance.customWallpaperUrl && (
                <button
                  type="button"
                  onClick={() => onUpdateAppearance({ customWallpaperUrl: '' })}
                  className="glass-subtle rounded-lg px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  {t('common.clear')}
                </button>
              )}
            </div>
          </label>
        </div>
      </div>
    </>
  );
};
