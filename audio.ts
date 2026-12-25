// The sounds of the game.
// Short sounds that the code makes itself. There are no sound files, and every sound plays in the background, so the
// game never waits for a sound to end. Each sound is a buffer made of steps. One step has 12 bytes: wave shape, pitch,
// length and volume.
let soundEnabled = true
let lastCinematicCue = -1
let soundMine = music.createSoundEffect(WaveShape.Noise, 600, 130, 70, 0, 75,
    SoundExpressionEffect.None, InterpolationCurve.Curve)
let soundPlace = music.createSoundEffect(WaveShape.Triangle, 330, 180, 80, 0, 100,
    SoundExpressionEffect.None, InterpolationCurve.Curve)
// Mining and placing make a sound very often. So their steps are only worked out again when the volume changes.
let mineSteps: Buffer = null
let placeSteps: Buffer = null
let stepsVolume = -1
// Tunes: each number is a pitch in hertz, 0 is a rest.
let soundSuccess = [523, 0, 784, 1047]
let soundCrystal = [659, 784, 988, 1319]
let cinematicMelody = [262, 392, 523, 0, 784, 659, 587, 523]
// Sounds that are still playing, and when each of them ends.
let liveSounds: Buffer[] = []
let liveUntil: number[] = []
let lastCleanup = 0

// Stops the sound output. On the Calliope mini this is only an emergency brake (see sendSound): right after a stop the
// sound output gets an empty block and can then stand still until the next restart. Every further sound would stay in
// memory until it is full and the game crashes.
//% shim=music::stopPlaying
function stopSoundOutput() { }

// The memory report of the Calliope mini: how often it was cleaned up (byte 0), how big the memory is (byte 8) and how
// many bytes are free (byte 12). The simulator has no report (null).
//% shim=pxt::getGCStats
function memoryReport(): Buffer { return null }

// Hands a sound to the sound output. The output reads the buffer while it plays, and silence writes into it. So never
// hand over a buffer that is needed again.
function sendSound(sound: Buffer) {
    let now = control.millis()
    for (let i = liveSounds.length - 1; i >= 0; i--) {
        if (liveUntil[i] <= now) {
            liveSounds.removeAt(i)
            liveUntil.removeAt(i)
        }
    }
    // Emergency brake: if less than one eighth of the memory is free, the sound output stops, at most
    // once per clean-up.
    let report = memoryReport()
    if (report && report.getNumber(NumberFormat.UInt32LE, 12) * 8 < report.getNumber(NumberFormat.UInt32LE, 8)) {
        let cleanup = report.getNumber(NumberFormat.UInt32LE, 0)
        if (cleanup != lastCleanup) {
            lastCleanup = cleanup
            stopSoundOutput()
        }
    }
    let length = 50
    for (let i = 0; i < sound.length; i += 12) length += sound.getNumber(NumberFormat.UInt16LE, i + 4)
    liveSounds.push(sound)
    liveUntil.push(now + length)
    music.playInstructions(0, sound)
}
// Mutes all playing sounds without stopping the sound output: wave 0 is silence, and with one millisecond per step the
// rest is over at once. The simulator plays a copy, so there the output is stopped.
function silence() {
    if (!memoryReport()) stopSoundOutput()
    while (liveSounds.length > 0) {
        let sound = liveSounds.pop()
        liveUntil.pop()
        for (let i = 0; i < sound.length; i += 12) {
            sound.setNumber(NumberFormat.UInt8LE, i, 0)
            sound.setNumber(NumberFormat.UInt16LE, i + 4, 1)
        }
    }
}
// Plays notes of the same length as one single sound (triangle wave).
function playNotes(notes: number[], noteLength: number) {
    let quiet = (music.volume() * music.volume()) >> 8
    let sound = control.createBuffer(notes.length * 12)
    for (let i = 0; i < notes.length; i++) {
        let loud = notes[i] == 0 ? 0 : (255 * quiet) >> 6
        sound.setNumber(NumberFormat.UInt8LE, i * 12, 1)
        sound.setNumber(NumberFormat.UInt16LE, i * 12 + 2, notes[i])
        sound.setNumber(NumberFormat.UInt16LE, i * 12 + 4, noteLength)
        sound.setNumber(NumberFormat.UInt16LE, i * 12 + 6, loud)
        sound.setNumber(NumberFormat.UInt16LE, i * 12 + 8, loud)
        sound.setNumber(NumberFormat.UInt16LE, i * 12 + 10, notes[i])
    }
    sendSound(sound)
}
// A sound that slides from one pitch and volume to another.
function playSweep(shape: WaveShape, fromPitch: number, toPitch: number,
    fromVolume: number, toVolume: number, length: number) {
    sendSound(music.createSoundEffect(shape, fromPitch, toPitch, fromVolume, toVolume, length,
        SoundExpressionEffect.None, InterpolationCurve.Curve).toBuffer())
}
function feedback(kind: number) {
    if (!soundEnabled) return
    if (kind == 2) playNotes(soundSuccess, 212)
    else if (kind == 3) playNotes(soundCrystal, 184)
    else {
        if (stepsVolume != music.volume()) {
            stepsVolume = music.volume()
            mineSteps = soundMine.toBuffer()
            placeSteps = soundPlace.toBuffer()
        }
        sendSound((kind == 0 ? mineSteps : placeSteps).slice(0))
    }
}
function cinematicAudio(cue: number) {
    // Each chapter of the intro (see cinematicCueAt) gets its own sound, once, when the chapter starts.
    if (cue == lastCinematicCue) return
    lastCinematicCue = cue
    if (!soundEnabled) return
    if (cue == 0) {
        playSweep(WaveShape.Sine, 65, 98, 45, 15, 4400)
        playNotes([131, 196, 294, 392, 330, 392, 294, 196], 552)
    }
    if (cue == 1) playSweep(WaveShape.Triangle, 130, 1046, 12, 85, 2200)
    if (cue == 2) {
        playSweep(WaveShape.Noise, 150, 2100, 12, 90, 2400)
        playNotes([262, 294, 330, 392, 523, 0, 659, 784], 332)
    }
    // The card "Calliope Hacker presents" gets a short tune.
    // The title (chapter 4) plays the same notes more slowly.
    if (cue == 3) {
        playNotes(cinematicMelody, 428)
        playSweep(WaveShape.Triangle, 260, 65, 110, 0, 1200)
    }
    if (cue == 4) {
        playSweep(WaveShape.Sawtooth, 120, 35, 115, 0, 1400)
        playNotes(cinematicMelody, 600)
    }
    if (cue == 5) playNotes([659, 784, 1047], 272)
}
