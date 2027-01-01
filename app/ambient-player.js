'use client';

import { useRef, useState } from 'react';

export default function AmbientPlayer() {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackError, setPlaybackError] = useState('');

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    setPlaybackError('');
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
      setPlaybackError('Stream unavailable. Check your connection and try again.');
    }
  };

  return (
    <>
      <audio
        ref={audioRef}
        src="https://stream.zeno.fm/f3wvbbqmdg8uv"
        preload="none"
        onPause={() => setIsPlaying(false)}
        onError={() => {
          setIsPlaying(false);
          setPlaybackError('Stream unavailable. Check your connection and try again.');
        }}
      />
      <div className="ambient-player">
        <div className="ambient-player-label">
          <span aria-hidden="true">🎵</span>
          <span>Gospel Ambient Player</span>
        </div>
        <button
          type="button"
          className="ambient-player-button"
          aria-label={isPlaying ? 'Pause Gospel Ambient Player' : 'Play Gospel Ambient Player'}
          aria-pressed={isPlaying}
          onClick={togglePlay}
        >
          <span aria-hidden="true">{isPlaying ? '⏸️' : '▶'}</span>
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        {playbackError && <span className="ambient-player-error" role="status">{playbackError}</span>}
      </div>
    </>
  );
}
