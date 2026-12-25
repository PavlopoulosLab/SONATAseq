'use strict';
// Live MIDI output, so the sequence can drive a synthesiser or music software.
let midiAccess = null,
    midiPort = null;
const midiChannels = new Map();

// Returns false when the listener asked for the built-in synth to stay quiet.
function sendMidi(event, at) {
    if (!midiPort) return;
    const message = SS.midiMessages(event, voices, midiChannels);
    if (!message) return;
    const when = performance.now() + Math.max(0, at - ctx.currentTime) * 1000;
    message.on.forEach(bytes => midiPort.send(bytes, when));
    midiPort.send(message.off, when + event.l * 1000);
    if ($('midiOnly').checked) return false
}

function midiQuiet() {
    if (!midiPort) return;
    for (let ch = 0; ch < 16; ch++) midiPort.send([0xb0 + ch, 123, 0])
}

function chooseMidiPort() {
    midiQuiet();
    midiChannels.clear();
    midiPort = midiAccess.outputs.get($('midiOut').value) || null;
    $('midiStatus').textContent = midiPort ? 'Sending notes to ' + midiPort.name + '.' : ''
}

function listMidiPorts() {
    const ports = [...midiAccess.outputs.values()];
    $('midiOut').replaceChildren(...ports.map(p => new Option(p.name, p.id)));
    if (midiPort) $('midiOut').value = midiPort.id;
    $('midiOut').hidden = $('midiOnlyLabel').hidden = !ports.length;
    chooseMidiPort();
    if (!ports.length) $('midiStatus').textContent = 'No MIDI output found. Connect a device or a virtual port.'
}

$('midiConnect').onclick = async () => {
    if (!navigator.requestMIDIAccess) return $('midiStatus').textContent = 'This browser has no Web MIDI support. Try Chrome, Edge or Firefox.';
    try {
        midiAccess = await navigator.requestMIDIAccess();
        midiAccess.onstatechange = listMidiPorts;
        listMidiPorts()
    } catch {
        $('midiStatus').textContent = 'MIDI access was not allowed. Change the site permission and try again.'
    }
};
$('midiOut').onchange = chooseMidiPort;
noteListeners.push(sendMidi);
silenceListeners.push(midiQuiet);
