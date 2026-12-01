import { useEffect, useRef, useState } from 'react';
import { Check, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import type { Worker } from '../types/ladder';
import { validateWorkerName } from '../utils/ladderEngine';

interface WorkerManagerModalProps {
  open: boolean;
  workers: readonly Worker[];
  onClose: () => void;
  onAdd: (name: string) => void;
  onUpdate: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onResetDefaults: () => void;
}

export function WorkerManagerModal({
  open,
  workers,
  onClose,
  onAdd,
  onUpdate,
  onDelete,
  onResetDefaults,
}: WorkerManagerModalProps) {
  const [newName, setNewName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => inputRef.current?.focus(), 20);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateWorkerName(newName, workers);
    if (!check.valid) {
      setAddError(check.error ?? '유효하지 않은 이름입니다.');
      return;
    }
    onAdd(check.normalized);
    setNewName('');
    setAddError(null);
  };

  const startEdit = (worker: Worker) => {
    setEditingId(worker.id);
    setEditingName(worker.name);
    setEditError(null);
  };

  const commitEdit = (id: string) => {
    const check = validateWorkerName(editingName, workers, id);
    if (!check.valid) {
      setEditError(check.error ?? '유효하지 않은 이름입니다.');
      return;
    }
    onUpdate(id, check.normalized);
    setEditingId(null);
    setEditError(null);
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="worker-crud-title"
        data-testid="worker-manager-modal"
      >
        <div className="modal-header">
          <h2 id="worker-crud-title" className="modal-title">
            작업자 마스터 관리 ({workers.length}명)
          </h2>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onClose}
            aria-label="작업자 관리 닫기"
            data-testid="worker-modal-close"
          >
            <X size={16} />
          </button>
        </div>

        <p style={{ margin: '0 0 12px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          기본 명단은 가상 예시 명단입니다. 실제 개인정보를 입력하지 마세요. 모든 변경사항은 현재 브라우저의{' '}
          <code>localStorage</code>에 저장되며 기기 간 동기화는 지원되지 않습니다.
        </p>

        <form onSubmit={handleAddSubmit} style={{ display: 'flex', gap: '8px' }}>
          <label htmlFor="new-worker-input" className="sr-only">
            새 작업자 이름
          </label>
          <input
            id="new-worker-input"
            ref={inputRef}
            type="text"
            className="text-input"
            placeholder="새 작업자 이름 (예: 김하늘)"
            value={newName}
            maxLength={20}
            onChange={(e) => {
              setNewName(e.target.value);
              if (addError) setAddError(null);
            }}
            data-testid="new-worker-input"
          />
          <button type="submit" className="btn btn-secondary-accent" style={{ flexShrink: 0 }} data-testid="add-worker-btn">
            <Plus size={16} />
            추가
          </button>
        </form>

        {addError && (
          <div className="alert-error" role="alert" style={{ marginTop: '8px' }} data-testid="worker-add-error">
            {addError}
          </div>
        )}

        {editError && (
          <div className="alert-error" role="alert" style={{ marginTop: '8px' }} data-testid="worker-edit-error">
            {editError}
          </div>
        )}

        <div className="worker-crud-list" role="list" aria-label="등록된 작업자 목록">
          {workers.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '18px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              등록된 작업자가 없습니다. 이름을 추가하거나 기본 가상 명단을 복원하세요.
            </div>
          ) : (
            workers.map((worker, index) => (
              <div key={worker.id} className="worker-crud-row" role="listitem" data-testid={`worker-row-${worker.name}`}>
                {editingId === worker.id ? (
                  <>
                    <input
                      type="text"
                      className="text-input"
                      aria-label={`${worker.name} 이름 수정`}
                      value={editingName}
                      maxLength={20}
                      onChange={(e) => {
                        setEditingName(e.target.value);
                        if (editError) setEditError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitEdit(worker.id);
                        } else if (e.key === 'Escape') {
                          setEditingId(null);
                          setEditError(null);
                        }
                      }}
                      data-testid="edit-worker-input"
                    />
                    <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary-accent"
                        onClick={() => commitEdit(worker.id)}
                        aria-label="수정 저장"
                        data-testid="save-worker-edit-btn"
                      >
                        <Check size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          setEditingId(null);
                          setEditError(null);
                        }}
                        aria-label="수정 취소"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                      <span style={{ color: 'var(--text-muted)', marginRight: '8px', fontSize: '0.78rem' }}>
                        #{index + 1}
                      </span>
                      {worker.name}
                    </span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => startEdit(worker)}
                        aria-label={`${worker.name} 수정`}
                        data-testid={`edit-worker-${worker.name}`}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => onDelete(worker.id)}
                        aria-label={`${worker.name} 삭제`}
                        data-testid={`delete-worker-${worker.name}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))
          )}
        </div>

        <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onResetDefaults}
            data-testid="reset-virtual-workers-btn"
          >
            <RotateCcw size={14} />
            기본 가상 명단 복원
          </button>
          <button type="button" className="btn btn-secondary-accent" onClick={onClose}>
            완료
          </button>
        </div>
      </div>
    </div>
  );
}
