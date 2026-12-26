'use strict';
// Live MIDI output, so the sequence can drive a synthesiser or music software.
let midiAccess = null,
    midiPort = null,
    // The chosen instrument, once it has gone away.
    midiLost = null;
const midiChannels = new Map();

function loseMidi() {
    midiLost = midiPort;
    midiPort = null;
    midiChannels.clear();
    sayMidi()
}
function sayMidi() {
    $('midiStatus').textContent = midiPort ? 'Sending notes to ' + midiPort.name + '.' : midiLost ? midiLost.name + ' is no longer connected. Plug it in again or choose another instrument.' : ''
}
// An instrument that was unplugged may refuse to be sent to. Returns whether it all went out.
function midiSend(list) {
    try {
        for (const [bytes, when] of list) midiPort.send(bytes, when);
        return true
    } catch {
        loseMidi();
        return false
    }
}

// Returns false when the listener asked for the built-in synth to stay quiet.
function sendMidi(event, at) {
    if (!midiPort) return;
    const message = SS.midiMessages(event, voices, midiChannels);
    if (!message) return;
    const when = performance.now() + Math.max(0, at - ctx.currentTime) * 1000;
    if (!midiSend([...message.on.map(bytes => [bytes, when]), [message.off, when + event.l * 1000]])) return;
    if ($('midiOnly').checked) return false
}

function midiQuiet() {
    if (!midiPort) return;
    midiSend(Array.from({ length: 16 }, (_, ch) => [[0xb0 + ch, 123, 0]]))
}

function chooseMidiPort() {
    midiQuiet();
    midiChannels.clear();
    midiPort = midiAccess.outputs.get($('midiOut').value) || null;
    if (midiPort) midiLost = null;
    sayMidi()
}

function listMidiPorts() {
    if (midiPort && !midiAccess.outputs.has(midiPort.id)) loseMidi();
    const ports = [...midiAccess.outputs.values()],
        mine = midiPort ?? midiLost;
    $('midiOut').replaceChildren(...ports.map(p => new Option(p.name, p.id)));
    // One that went away is chosen again when it comes back, and no other takes its place unasked.
    if (mine) $('midiOut').value = mine.id;
    $('midiOut').hidden = $('midiOnlyLabel').hidden = !ports.length;
    chooseMidiPort();
    if (!ports.length && !midiLost) $('midiStatus').textContent = 'No MIDI output found. Connect a device or a virtual port.'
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
