'use strict';
// Guided tours: a few steps that set the Studio up, play something and say what to listen for.
const globinPair = () => {
    const seq = TOUR_GLOBIN.entry.sequence.value;
    if (rows[1]?.name.includes('E7V') && L === seq.length) return;
    setView('science');
    $('type').value = 'Protein';
    load('>HBB_HUMAN P68871\n' + seq, 'Human beta globin · P68871');
    addKnown([TOUR_GLOBIN]);
    hearVariant(0);
    // hearVariant sets the whole range around the change. The steps choose their own.
};
const part = (a, b) => {
    $('from').value = a;
    $('to').value = b;
    range()
};
// Title, and steps: { at, text, set, play }. `at` is what the step is about, the alignment if it names nothing. `set` prepares the step, and `play` says whether it sounds.
const TOURS = [
    ['Hear the sickle cell change', 'One letter of 147, and what it does to the tune.', [
        { text: 'This is beta globin, half of the protein that carries oxygen in your blood. Each letter is an amino acid, and each has its own note. First, the healthy human protein, letters 1 to 24.', play: true, set: () => {
            globinPair();
            hearKnown({});
            part(1, 24);
            chooseRows([0])
        } },
        { text: 'Now the same stretch from a person with sickle cell disease. One letter is different: position 7 changed from E to V, which is written E7V. Can you hear it?', play: true, set: () => {
            globinPair();
            hearKnown({});
            part(1, 24);
            chooseRows([1])
        } },
        { text: 'Both at once, the healthy protein on the left and the changed one on the right. They are the same except at column 7, where a bell marks the change that UniProt lists as the cause of sickle cell disease.', play: true, set: () => {
            globinPair();
            chooseRows([0, 1]);
            hearKnown({ markAt: MARK_KINDS[2] });
            part(1, 24)
        } },
        { text: 'Only the difference. In this listening mode, letters that match the reference are silent. A single note is left out of 147.', play: true, set: () => {
            globinPair();
            chooseRows([0, 1]);
            hearKnown({});
            $('mode').value = 'Differences';
            part(1, 24)
        } },
        { text: 'A computer model, AlphaMissense, scores this change only 0.22 out of 1, likely harmless. It is wrong about the disease, because the protein still folds. The trouble is that copies stick together. Predictions are hints, not answers, so the Studio shows them apart from what is known.', play: false, set: () => {
            globinPair();
            hearKnown({ effectRough: EFFECT_KINDS[1], markAt: MARK_KINDS[2] });
            part(1, L);
            seek(6);
            tab(12)
        } },
        { text: 'Last, the two places that hold the iron of the heme, where oxygen sits: letters 64 and 93. A lower bell rings there, and once in between, at 83, where a small molecule holds on that helps the blood let go of oxygen. Everything you used is in the Protein tab, under Annotations, and it works with other proteins too.', play: true, set: () => {
            globinPair();
            chooseRows([0]);
            hearKnown({ markAt: MARK_KINDS[1] });
            part(60, 97)
        } }
    ]],
    ['Make a song from insulin', 'Pick a sound, change the band and save it.', [
        { at: 'notes', text: 'Human insulin is 110 letters long. The Studio turns them into a tune and adds a band. The letters choose the notes, and the band is made up around them.', play: true, set: () => {
            setView('music');
            pick(shelf.findIndex(x => x[2] === 'P01308'));
            tab(LISTEN)
        } },
        { at: 'paneHead', text: 'The same letters in another style. Only the band, the key and the speed changed. There are fifteen styles in the Sound tab.', play: true, set: () => {
            preset(6);
            tab(0)
        } },
        { at: 'paneHead', text: 'Add a room. Concert hall puts reverb around the music, and Effects & filters has echo, chorus, warmth, bass, treble and fades too.', play: true, set: () => {
            ACTIONS.fx(1);
            tab(3)
        } },
        { at: 'pianoBox', text: 'Your turn. Type A S D F G or press the keys of the piano while it plays. Keep me in key is on, so nothing you play is wrong. Press Record what I play to add your part to the piece.', play: true, set: () => {
            tab(LISTEN);
            $('alongBox').open = $('pianoBox').open = true
        } },
        { at: 'paneHead', text: 'When you like it, save it here before you finish: sound, separate tracks, sheet music, MIDI or a video to share. Save session keeps all of it for later. After the tour your earlier work comes back.', play: false, set: () => tab(6) }
    ]]
];
let touring = null;
$('tourList').innerHTML = TOURS.map(([title, about], i) => '<button ' + act('tour', i) + '>' + title + '<small>' + about + '</small></button>').join('');
ACTIONS.tour = i => {
    $('tourBox').close();
    startTour(i)
};
$('tourOpen').onclick = () => $('tourBox').showModal();
$('tourNot').onclick = () => $('tourBox').close();

function startTour(i) {
    if (touring) endTour();
    silence();
    keepTake();
    remember();
    // The work is copied, because parts of it, such as the note map, are changed in place.
    touring = { steps: TOURS[i][2], at: 0, before: present, work: JSON.parse(JSON.stringify(workNow())), view, page, pos, typed: { input: val('input') === raw ? null : val('input'), variants: val('variants') === variantText ? null : val('variants') } };
    $('tourTitle').textContent = TOURS[i][0];
    $('tour').hidden = false;
    document.body.classList.add('touring');
    // The first sound needs a press in some browsers, and a tour opened from a link has had none.
    showStep(!!navigator.userActivation?.hasBeenActive);
    $('tourTitle').focus()
}
// Whether a step, Undo or a first try is loading, and not the visitor.
let staged = false;
function onStage(f) {
    const was = staged;
    staged = true;
    try {
        return f()
    } finally {
        staged = was
    }
}
// Whoever opens something of their own has left the tour. Their work comes back first, and the new is opened
// over it, so that keeping, Undo and settings are as if there had been no tour. `opened` tells a success.
// `here` is for what is opened from a panel: it stays the one in front, and the alphabet chosen for it counts.
const leavingTour = (f, { opened = () => true, here = false } = {}) => function(...a) {
    if (!touring || staged) return f(...a);
    const first = onStage(() => f(...a));
    if (!opened(first)) return first;
    const type = val('type'),
        toured = tuneToured;
    if (here) {
        leaveHere();
        $('type').value = type
    } else leaveTour();
    const done = f(...a);
    // A tune made in the tour follows the note map of what is open now.
    if (toured) writeTune();
    return done
};
load = leavingTour(load, { here: true });
demo = leavingTour(demo);
pick = leavingTour(pick);
openPair = leavingTour(openPair);
openSession = leavingTour(openSession, { opened: x => x === true });
applyState = leavingTour(applyState, { opened: x => x === true });
{
    const back = bringBack;
    bringBack = state => onStage(() => back(state))
}
function showStep(sounds = true) {
    const step = touring.steps[touring.at];
    silence();
    onStage(step.set);
    // What a button would say about itself is not news here.
    $('notice').textContent = '';
    $('tourText').textContent = step.text;
    $('tourCount').textContent = touring.at + 1 + ' of ' + touring.steps.length;
    $('tourBack').disabled = !touring.at;
    $('tourAgain').hidden = !step.play;
    // What the step is about stands under the header, clear of the tour itself.
    $(step.at ?? 'aligncard').scrollIntoView({ block: 'start' });
    $('tourNext').textContent = touring.at === touring.steps.length - 1 ? 'Finish' : 'Next';
    if (step.play && sounds) playStep()
}
function playStep() {
    silence();
    pos = A;
    play().catch(e => tell(e.message))
}
function leaveTour() {
    const { before } = touring;
    touring = null;
    $('tour').hidden = true;
    document.body.classList.remove('touring');
    silence();
    // Notes recorded over the tour belong to it.
    keepTake();
    bringBack(before);
    // The visitor's own note map is back, so a tune made in the tour is written again with that one.
    if (tuneToured) {
        tuneToured = false;
        writeTune()
    }
    remember()
}
// The same, with the panel in front left where it is.
function leaveHere() {
    const [seen, open] = [view, page];
    leaveTour();
    setView(seen, false);
    if (VIEW_TABS[seen].includes(open)) tab(open)
}
function endTour() {
    if (!touring) return;
    // A part played over the tour is a step of its own, so Undo can bring it back.
    silence();
    keepTake();
    remember();
    const { view: seen, page: open, pos: at, typed } = touring;
    leaveTour();
    // What was typed but not yet loaded.
    for (const id in typed)
        if (typed[id] !== null) $(id).value = typed[id];
    setView(seen);
    tab(open);
    if (at >= A && at <= B) seek(at);
    remember();
    $('tourOpen').focus();
    tell('Your work is back as it was.')
}
$('tourNext').onclick = () => {
    if (++touring.at >= touring.steps.length) return endTour();
    showStep()
};
$('tourBack').onclick = () => {
    touring.at--;
    showStep()
};
$('tourAgain').onclick = playStep;
$('tourClose').onclick = endTour;
