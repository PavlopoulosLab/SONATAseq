'use strict';
(() => {
    const SS = globalThis.SS ||= {};
    const PITCHED = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];
    // MIDI bytes for one note event. `channels` remembers which instrument got which channel.
    SS.midiMessages = (event, voices, channels) => {
        const on = [];
        let channel = channels.get(event.sound);
        if (channel === undefined) {
            channel = event.sound === 'Drums' ? 9 : PITCHED[[...channels.keys()].filter(k => k !== 'Drums').length];
            if (channel === undefined) return null;
            channels.set(event.sound, channel);
            on.push([0xc0 + channel, voices[event.sound] ?? 0])
        }
        on.push([0x90 + channel, event.p, Math.max(1, Math.min(127, Math.round(event.v * 110)))]);
        return { on, off: [0x80 + channel, event.p, 0] }
    }
})();
