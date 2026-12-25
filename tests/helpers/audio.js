// A stand-in for Web Audio that remembers its nodes, how they are connected and what was scheduled.
class Param {
    constructor(value = 0) { this.value = value; this.steps = [] }
    setValueAtTime(v, t) { this.steps.push(['set', v, t]); return this }
    linearRampToValueAtTime(v, t) { this.steps.push(['line', v, t]); return this }
    exponentialRampToValueAtTime(v, t) { this.steps.push(['curve', v, t]); return this }
    setTargetAtTime(v, t) { this.steps.push(['target', v, t]); return this }
    cancelScheduledValues(t) { this.steps = this.steps.filter(s => s[2] < t); return this }
}
export class FakeAudio {
    constructor(channels = 2, length = 0, sampleRate = 44100) {
        Object.assign(this, { length, sampleRate, currentTime: 0, nodes: [], started: [], destination: { kind: 'destination', to: [] } });
        for (const kind of ['Gain', 'Delay', 'BiquadFilter', 'DynamicsCompressor', 'Analyser', 'StereoPanner', 'Oscillator', 'BufferSource', 'Convolver', 'WaveShaper', 'MediaStreamDestination'])
            this['create' + kind] = () => this.node(kind)
    }
    node(kind) {
        const n = {
            kind, to: [], connect: x => (n.to.push(x), x), disconnect() { n.to = [] },
            start: t => this.started.push([kind, t]), stop() {}, setPeriodicWave() {},
            getFloatTimeDomainData() {}, getByteFrequencyData() {}, getFloatFrequencyData() {}, stream: { getAudioTracks: () => ['sound'] }
        };
        for (const p of ['gain', 'delayTime', 'frequency', 'Q', 'threshold', 'ratio', 'attack', 'release', 'knee', 'pan', 'detune']) n[p] = new Param();
        this.nodes.push(n);
        return n
    }
    createPeriodicWave() { return {} }
    createBuffer(channels, length, sampleRate) { const d = Array.from({ length: channels }, () => new Float32Array(length)); return { length, sampleRate, getChannelData: k => d[k] } }
    resume() { return Promise.resolve() }
    startRendering() { return Promise.resolve(this.createBuffer(2, 8, this.sampleRate)) }
}
