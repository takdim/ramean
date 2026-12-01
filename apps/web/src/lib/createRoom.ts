import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSocket } from './socket';
import { playCue, unlockAudio } from './audio';

const HOST_TOKEN_PREFIX = 'ramean:hostToken:';

export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

export function useCreateRoom() {
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createRoom = (preselectGameId?: string) => {
    if (creating) return;
    unlockAudio();
    playCue('ui_click');
    setCreating(true);
    setError(null);

    const socket = getSocket();
    const timeoutId = window.setTimeout(() => {
      setCreating(false);
      setError('Server belum merespons. Pastikan server Ramean sudah jalan ya!');
    }, 6000);

    socket.emit('host:create', (res) => {
      window.clearTimeout(timeoutId);
      setCreating(false);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      try {
        sessionStorage.setItem(`${HOST_TOKEN_PREFIX}${res.code}`, res.hostToken);
        localStorage.setItem(`${HOST_TOKEN_PREFIX}${res.code}`, res.hostToken);
      } catch {
        // Ignore storage errors
      }
      navigate(`/host/${res.code}`, {
        state: {
          initialRoom: res.room,
          hostToken: res.hostToken,
          preselectGameId,
        },
      });
    });
  };

  return { createRoom, creating, error };
}
