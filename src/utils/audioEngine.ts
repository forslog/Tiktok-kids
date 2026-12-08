import { MUSIC_TRACKS } from '../data/presets';
import { MusicTrackId } from '../types';

class DynamicMusicEngine {
  private ctx: AudioContext | null = null;
  private timerId: number | null = null;
  private step = 0;
  private currentTrackId: MusicTrackId = 'none';
  private volume = 0.14;

  public start(trackId: MusicTrackId, volume = 0.14) {
    this.stop();
    if (trackId === 'none') return;

    const track = MUSIC_TRACKS.find((t) => t.id === trackId);
    if (!track || track.notes.length === 0) return;

    this.currentTrackId = trackId;
    this.volume = Math.max(0, Math.min(1, volume));

    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      return;
    }

    const intervalMs = Math.max(220, Math.round((60 / track.bpm) * 1000));
    this.step = 0;

    const playNote = () => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const freq = track.notes[this.step % track.notes.length];
      this.step += 1;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = track.waveform;
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.002, this.volume * 0.25), now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(0.45, intervalMs / 1000));

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + Math.min(0.48, intervalMs / 1000));
    };

    playNote();
    this.timerId = window.setInterval(playNote, intervalMs);
  }

  public setVolume(volume: number) {
    this.volume = Math.max(0, Math.min(1, volume));
  }

  public stop() {
    if (this.timerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.currentTrackId = 'none';
  }

  public getActiveTrack(): MusicTrackId {
    return this.currentTrackId;
  }
}

export const musicEngine = new DynamicMusicEngine();
