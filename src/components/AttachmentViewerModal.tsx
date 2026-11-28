import React, { useState, useEffect } from 'react';
import { 
  X, 
  Download, 
  Trash2, 
  ZoomIn, 
  ZoomOut, 
  RotateCw, 
  Maximize2, 
  Minimize2, 
  ChevronLeft, 
  ChevronRight, 
  FileText, 
  Image as ImageIcon, 
  FileCode, 
  ExternalLink, 
  Copy, 
  Check, 
  Paperclip 
} from 'lucide-react';
import { TicketAttachment } from '../types';

interface AttachmentViewerModalProps {
  attachment: TicketAttachment | null;
  attachmentsList?: TicketAttachment[];
  onClose: () => void;
  onSelectAttachment?: (att: TicketAttachment) => void;
  onDeleteAttachment?: (id: string, name: string) => void;
}

export const AttachmentViewerModal: React.FC<AttachmentViewerModalProps> = ({
  attachment,
  attachmentsList = [],
  onClose,
  onSelectAttachment,
  onDeleteAttachment
}) => {
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [imgDimensions, setImgDimensions] = useState<{ width: number; height: number } | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loadingText, setLoadingText] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  // Find index in list
  const currentIndex = attachmentsList.findIndex(a => a.id === attachment?.id);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < attachmentsList.length - 1;

  // Reset transforms when attachment changes
  useEffect(() => {
    setZoomLevel(1);
    setRotation(0);
    setImgDimensions(null);
    setTextContent(attachment?.text_content || null);

    if (attachment && isTextFile(attachment) && !attachment.text_content) {
      loadTextFile(attachment);
    }
  }, [attachment?.id]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && hasPrev && onSelectAttachment) {
        onSelectAttachment(attachmentsList[currentIndex - 1]);
      } else if (e.key === 'ArrowRight' && hasNext && onSelectAttachment) {
        onSelectAttachment(attachmentsList[currentIndex + 1]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentIndex, hasPrev, hasNext, attachmentsList, onClose, onSelectAttachment]);

  if (!attachment) return null;

  // Determine file category
  const fileName = attachment.file_name || 'Attachment';
  const fileExt = fileName.split('.').pop()?.toLowerCase() || '';
  const fileType = (attachment.file_type || '').toLowerCase();

  const isImage = 
    fileType.startsWith('image/') || 
    ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'].includes(fileExt);

  const isPdf = 
    fileType === 'application/pdf' || 
    fileExt === 'pdf';

  function isTextFile(att: TicketAttachment): boolean {
    const type = (att.file_type || '').toLowerCase();
    const ext = (att.file_name || '').split('.').pop()?.toLowerCase() || '';
    return (
      type.startsWith('text/') || 
      ['txt', 'log', 'json', 'csv', 'xml', 'md', 'js', 'ts', 'tsx', 'jsx', 'html', 'css', 'sql', 'sh', 'env', 'yml', 'yaml'].includes(ext)
    );
  }

  async function loadTextFile(att: TicketAttachment) {
    if (att.text_content) {
      setTextContent(att.text_content);
      return;
    }
    const sourceUrl = att.data_url || att.file_url;
    if (!sourceUrl) return;

    if (sourceUrl.startsWith('data:')) {
      try {
        const base64Part = sourceUrl.split(',')[1];
        if (base64Part) {
          const decoded = decodeURIComponent(escape(atob(base64Part)));
          setTextContent(decoded);
          return;
        }
      } catch (e) {
        console.warn('Could not decode data url:', e);
      }
    }

    try {
      setLoadingText(true);
      const res = await fetch(sourceUrl);
      if (res.ok) {
        const txt = await res.text();
        setTextContent(txt);
      }
    } catch (err) {
      console.warn('Could not fetch text content:', err);
    } finally {
      setLoadingText(false);
    }
  }

  const effectiveUrl = attachment.data_url || attachment.file_url || '';

  const handleDownload = () => {
    if (!effectiveUrl) {
      if (textContent) {
        const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = attachment.file_name || 'attachment.txt';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
      return;
    }
    const a = document.createElement('a');
    a.href = effectiveUrl;
    a.download = attachment.file_name || 'attachment';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopyText = () => {
    if (textContent) {
      navigator.clipboard.writeText(textContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div 
        className={`bg-slate-900 border border-slate-700 rounded-xl shadow-2xl flex flex-col overflow-hidden text-slate-100 transition-all ${
          isFullscreen 
            ? 'w-full h-full rounded-none' 
            : 'w-full max-w-5xl h-[88vh] max-h-[850px]'
        }`}
      >
        {/* Top Header Bar */}
        <div className="bg-slate-950 px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {isImage ? (
              <div className="p-1.5 bg-blue-900/60 border border-blue-600/40 rounded-lg text-blue-400 shrink-0">
                <ImageIcon className="w-4 h-4" />
              </div>
            ) : isPdf ? (
              <div className="p-1.5 bg-red-900/60 border border-red-600/40 rounded-lg text-red-400 shrink-0">
                <FileText className="w-4 h-4" />
              </div>
            ) : isTextFile(attachment) ? (
              <div className="p-1.5 bg-emerald-900/60 border border-emerald-600/40 rounded-lg text-emerald-400 shrink-0">
                <FileCode className="w-4 h-4" />
              </div>
            ) : (
              <div className="p-1.5 bg-slate-800 border border-slate-700 rounded-lg text-slate-400 shrink-0">
                <Paperclip className="w-4 h-4" />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-sm text-white truncate max-w-md" title={attachment.file_name}>
                  {attachment.file_name}
                </h2>
                {attachmentsList.length > 1 && (
                  <span className="text-[11px] px-2 py-0.5 bg-slate-800 border border-slate-700 text-slate-400 rounded-full font-mono shrink-0">
                    {currentIndex + 1} / {attachmentsList.length}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-400 truncate">
                {attachment.file_size ? <span>{formatFileSize(attachment.file_size)}</span> : null}
                {attachment.file_size && <span>•</span>}
                <span>Uploaded by {attachment.uploaded_by || 'User'}</span>
                {imgDimensions && (
                  <>
                    <span>•</span>
                    <span className="font-mono text-blue-400">{imgDimensions.width} × {imgDimensions.height} px</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Image zoom controls */}
            {isImage && (
              <div className="hidden sm:flex items-center gap-1 bg-slate-800/80 border border-slate-700/80 rounded-lg p-1 mr-1">
                <button
                  type="button"
                  onClick={() => setZoomLevel(prev => Math.max(0.25, prev - 0.25))}
                  className="p-1 hover:bg-slate-700 rounded text-slate-300 hover:text-white cursor-pointer"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-mono px-1.5 text-slate-300 min-w-[42px] text-center">
                  {Math.round(zoomLevel * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomLevel(prev => Math.min(4, prev + 0.25))}
                  className="p-1 hover:bg-slate-700 rounded text-slate-300 hover:text-white cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation(prev => (prev + 90) % 360)}
                  className="p-1 hover:bg-slate-700 rounded text-slate-300 hover:text-white cursor-pointer ml-1"
                  title="Rotate 90°"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => { setZoomLevel(1); setRotation(0); }}
                  className="px-1.5 py-0.5 text-[10px] hover:bg-slate-700 rounded text-slate-400 hover:text-white cursor-pointer"
                  title="Reset Zoom"
                >
                  Reset
                </button>
              </div>
            )}

            {/* Copy button for text */}
            {isTextFile(attachment) && textContent && (
              <button
                type="button"
                onClick={handleCopyText}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Copy Text Content"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
              </button>
            )}

            {/* Open Original / Download */}
            {effectiveUrl && (
              <a
                href={effectiveUrl}
                target="_blank"
                rel="noreferrer"
                className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
                title="Open in new window"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}

            <button
              type="button"
              onClick={handleDownload}
              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white rounded-lg font-semibold text-xs transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
              title={`Save / Download '${attachment.file_name}' to disk`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save File</span>
            </button>

            {onDeleteAttachment && (
              <button
                type="button"
                onClick={() => {
                  if (confirm(`Are you sure you want to delete '${attachment.file_name}'?`)) {
                    onDeleteAttachment(attachment.id, attachment.file_name);
                    onClose();
                  }
                }}
                className="p-1.5 hover:bg-red-950/60 text-slate-400 hover:text-red-400 rounded-lg transition-colors cursor-pointer"
                title="Delete attachment"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsFullscreen(prev => !prev)}
              className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer hidden md:block"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer ml-1"
              title="Close (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Content Body */}
        <div className="flex-1 relative overflow-hidden bg-slate-950/60 flex items-center justify-center p-2 sm:p-4">
          
          {/* Navigation Previous Button */}
          {hasPrev && onSelectAttachment && (
            <button
              type="button"
              onClick={() => onSelectAttachment(attachmentsList[currentIndex - 1])}
              className="absolute left-3 top-1/2 -translate-y-1/2 z-20 p-2.5 bg-slate-900/90 hover:bg-slate-800 text-white rounded-full border border-slate-700 shadow-xl transition-all hover:scale-105 cursor-pointer backdrop-blur-sm"
              title={`Previous: ${attachmentsList[currentIndex - 1].file_name} (Left Arrow)`}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          {/* Navigation Next Button */}
          {hasNext && onSelectAttachment && (
            <button
              type="button"
              onClick={() => onSelectAttachment(attachmentsList[currentIndex + 1])}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-20 p-2.5 bg-slate-900/90 hover:bg-slate-800 text-white rounded-full border border-slate-700 shadow-xl transition-all hover:scale-105 cursor-pointer backdrop-blur-sm"
              title={`Next: ${attachmentsList[currentIndex + 1].file_name} (Right Arrow)`}
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}

          {/* 1. IMAGE VIEWER */}
          {isImage && (
            <div className="w-full h-full flex items-center justify-center overflow-auto p-4 select-none">
              <img
                src={effectiveUrl}
                alt={attachment.file_name}
                referrerPolicy="no-referrer"
                onLoad={(e) => {
                  const target = e.currentTarget;
                  setImgDimensions({
                    width: target.naturalWidth,
                    height: target.naturalHeight
                  });
                }}
                style={{
                  transform: `scale(${zoomLevel}) rotate(${rotation}deg)`,
                  transition: 'transform 0.15s ease-out'
                }}
                className="max-h-full max-w-full object-contain rounded shadow-2xl drop-shadow-lg cursor-grab active:cursor-grabbing"
              />
            </div>
          )}

          {/* 2. PDF VIEWER */}
          {isPdf && (
            <div className="w-full h-full flex flex-col bg-slate-900 rounded-lg overflow-hidden border border-slate-800">
              <iframe
                src={effectiveUrl}
                title={attachment.file_name}
                className="w-full h-full border-0 bg-white"
              />
            </div>
          )}

          {/* 3. TEXT / CODE / LOGS VIEWER */}
          {!isImage && !isPdf && isTextFile(attachment) && (
            <div className="w-full h-full bg-slate-950 border border-slate-800 rounded-lg flex flex-col overflow-hidden">
              <div className="bg-slate-900/90 px-4 py-2 border-b border-slate-800 text-xs font-mono text-slate-400 flex items-center justify-between">
                <span>File Content Preview ({fileExt.toUpperCase()})</span>
                {textContent && (
                  <span>{textContent.split('\n').length} lines • {textContent.length} characters</span>
                )}
              </div>
              <div className="flex-1 overflow-auto p-4 font-mono text-[12px] text-emerald-400 bg-slate-950 leading-relaxed whitespace-pre-wrap selection:bg-emerald-900 selection:text-white">
                {loadingText ? (
                  <div className="p-8 text-center text-slate-500">Loading text content...</div>
                ) : textContent !== null ? (
                  textContent
                ) : (
                  <div className="p-8 text-center text-slate-500">
                    Text content preview not available. Use the Download button to view file.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 4. GENERIC DOCUMENT / OTHER BINARY FILES */}
          {!isImage && !isPdf && !isTextFile(attachment) && (
            <div className="flex flex-col items-center justify-center p-8 bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full text-center space-y-4 shadow-xl">
              <div className="w-20 h-20 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center text-blue-400 shadow-inner">
                <FileText className="w-10 h-10" />
              </div>
              <div className="space-y-1 max-w-full px-2">
                <div className="font-bold text-base text-white truncate" title={attachment.file_name}>
                  {attachment.file_name}
                </div>
                <div className="text-xs text-slate-400">
                  {formatFileSize(attachment.file_size)} • {fileExt.toUpperCase()} Document
                </div>
                <div className="text-[11px] text-slate-500 pt-1">
                  Uploaded by {attachment.uploaded_by || 'User'} on {attachment.created_at ? new Date(attachment.created_at).toLocaleDateString() : 'Today'}
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center gap-2.5 w-full">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-md"
                >
                  <Download className="w-4 h-4" />
                  <span>Save / Download File</span>
                </button>
                {effectiveUrl && (
                  <a
                    href={effectiveUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer border border-slate-700"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Open Link</span>
                  </a>
                )}
              </div>
            </div>
          )}

        </div>

        {/* Bottom Thumbnail Strip (if multiple attachments) */}
        {attachmentsList.length > 1 && (
          <div className="bg-slate-950 px-4 py-2 border-t border-slate-800 flex items-center gap-2 overflow-x-auto shrink-0">
            <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider pr-1 shrink-0">
              Attached ({attachmentsList.length})
            </span>
            {attachmentsList.map((att, idx) => {
              const isSelected = att.id === attachment.id;
              const attExt = (att.file_name || '').split('.').pop()?.toLowerCase() || '';
              const attIsImg = (att.file_type || '').startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(attExt);
              const previewSrc = att.data_url || att.file_url;

              return (
                <button
                  key={att.id || idx}
                  type="button"
                  onClick={() => onSelectAttachment && onSelectAttachment(att)}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-all shrink-0 cursor-pointer border ${
                    isSelected 
                      ? 'bg-blue-900/60 border-blue-500 text-white font-semibold' 
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                  }`}
                  title={att.file_name}
                >
                  {attIsImg && previewSrc ? (
                    <img 
                      src={previewSrc} 
                      alt="" 
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 object-cover rounded" 
                    />
                  ) : (
                    <FileText className="w-3.5 h-3.5" />
                  )}
                  <span className="truncate max-w-[120px]">{att.file_name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
