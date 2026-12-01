import { describe, expect, it, vi } from 'vitest';
import { createLivePoller, liveChannels, parseLive, type LiveValues } from '../web/src/scripts/livePoll';

const empty: LiveValues = { live_match_url: '', live_match_2_url: '' };
const yt = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

function setup(responses: Array<unknown | Error>, visible = () => true) {
  const onChange = vi.fn();
  const fetchLive = vi.fn(async () => { const next = responses.shift(); if (next instanceof Error) throw next; return next; });
  return { poller: createLivePoller({ initial: empty, fetchLive, isVisible: visible, onChange }), onChange, fetchLive };
}

describe('sondeo del directo', () => {
  it('avisa cuando cambia una URL y no cuando se repite', async () => {
    const { poller, onChange } = setup([{ live_match_url: yt, live_match_2_url: '' }, { live_match_url: yt, live_match_2_url: '' }]);
    await poller.tick();
    await poller.tick();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ live_match_url: yt, live_match_2_url: '' });
    expect(liveChannels(poller.current)[0].embed).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');
  });

  it('si la API falla o responde algo inesperado, conserva el último valor', async () => {
    const { poller, onChange } = setup([{ live_match_url: yt, live_match_2_url: '' }, new Error('red'), { code: 'unavailable' }]);
    await poller.tick();
    await poller.tick();
    await poller.tick();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(poller.current.live_match_url).toBe(yt);
  });

  it('no consulta con la pestaña oculta y sí al volver a ser visible', async () => {
    let visible = false;
    const { poller, fetchLive, onChange } = setup([{ live_match_url: '', live_match_2_url: yt }], () => visible);
    await poller.tick();
    expect(fetchLive).not.toHaveBeenCalled();
    visible = true;
    await poller.tick();
    expect(fetchLive).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ live_match_url: '', live_match_2_url: yt });
  });

  it('canales como en LiveMatch.tsx: iframe solo para YouTube, enlace externo para HTTPS', () => {
    const [youtube, other] = liveChannels({ live_match_url: yt, live_match_2_url: 'https://example.org/stream' });
    expect(youtube.external).toBe(yt);
    expect(other).toEqual({ embed: '', external: 'https://example.org/stream' });
    expect(liveChannels({ live_match_url: 'javascript:alert(1)', live_match_2_url: 'http://x.org' })).toEqual([{ embed: '', external: '' }, { embed: '', external: '' }]);
    expect(() => parseLive({ live_match_url: yt })).toThrow();
  });
});
