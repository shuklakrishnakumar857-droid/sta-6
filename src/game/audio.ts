import { RADIO_STATIONS } from './constants';
import type { SimEvent, WeaponId } from './types';

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface HelicopterAudioState {
  active: boolean;
  rotorSpeed: number;
  variant: 'heli' | 'heli_exec' | 'heli_ev';
  collective: number; // -1 descend, 0 hover/cruise, +1 climb
  airSpeedMph: number;
  distanceGain: number; // 1.0 when piloting, attenuated by distance when nearby
  inCockpit: boolean;
}

export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private driftGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;

  // Real multi-layer helicopter synthesis nodes
  private heliMasterGain: GainNode | null = null;
  private heliCabinFilter: BiquadFilterNode | null = null;
  private heliBladeLfo: OscillatorNode | null = null;
  private heliTailLfo: OscillatorNode | null = null;
  private heliThumpFilter: BiquadFilterNode | null = null;
  private heliSlapFilter: BiquadFilterNode | null = null;
  private heliTailFilter: BiquadFilterNode | null = null;
  private heliThumpDepth: GainNode | null = null;
  private heliSlapDepth: GainNode | null = null;
  private heliTailVca: GainNode | null = null;
  private heliRotorSubOsc: OscillatorNode | null = null;
  private heliSubDepth: GainNode | null = null;
  private heliTurbineOsc: OscillatorNode | null = null;
  private heliTurbineGain: GainNode | null = null;
  private heliWhineOsc: OscillatorNode | null = null;
  private heliWhineFilter: BiquadFilterNode | null = null;
  private heliWhineGain: GainNode | null = null;

  private muted = false;
  private radioStepTimer = 0;
  private radioStep = 0;
  private unlocked = false;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.44;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Multi-harmonic engine synth (fundamental + octave growl through resonant lowpass)
      const engOsc = ctx.createOscillator();
      engOsc.type = 'sawtooth';
      engOsc.frequency.value = 52;
      const engSub = ctx.createOscillator();
      engSub.type = 'triangle';
      engSub.frequency.value = 26;

      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 280;
      engFilter.Q.value = 2.4;

      const engGain = ctx.createGain();
      engGain.gain.value = 0;
      engOsc.connect(engFilter);
      engSub.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(master);
      engOsc.start();
      engSub.start();
      this.engineOsc = engOsc;
      this.engineSubOsc = engSub;
      this.engineFilter = engFilter;
      this.engineGain = engGain;

      // Filtered tire screech noise loop for handbrake drifting
      const screechLen = ctx.sampleRate;
      const screechBuf = ctx.createBuffer(1, screechLen, ctx.sampleRate);
      const sData = screechBuf.getChannelData(0);
      for (let i = 0; i < screechLen; i++) sData[i] = Math.random() * 2 - 1;
      const screechSrc = ctx.createBufferSource();
      screechSrc.buffer = screechBuf;
      screechSrc.loop = true;
      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1850;
      screechFilter.Q.value = 6.5;
      const driftGain = ctx.createGain();
      driftGain.gain.value = 0;
      screechSrc.connect(screechFilter);
      screechFilter.connect(driftGain);
      driftGain.connect(master);
      screechSrc.start();
      this.driftGain = driftGain;

      // Continuous siren osc
      const sirOsc = ctx.createOscillator();
      sirOsc.type = 'triangle';
      sirOsc.frequency.value = 640;
      const sirGain = ctx.createGain();
      sirGain.gain.value = 0;
      sirOsc.connect(sirGain);
      sirGain.connect(master);
      sirOsc.start();
      this.sirenOsc = sirOsc;
      this.sirenGain = sirGain;

      // Ambient rain wash noise loop (lowpass filtered pink/white noise)
      const rainLen = ctx.sampleRate * 2;
      const rainBuf = ctx.createBuffer(1, rainLen, ctx.sampleRate);
      const rData = rainBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < rainLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        rData[i] = (b0 + b1 + b2 + white * 0.18) * 0.5;
      }
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = rainBuf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'lowpass';
      rainFilter.frequency.value = 1350;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start();
      this.rainFilter = rainFilter;
      this.rainGain = rainGain;

      // Real Helicopter Acoustic Synthesis Graph:
      // 1) Aerodynamic brown/pink turbulence buffer -> dual blade-pass chop bands + tail rotor band
      const rotorLen = ctx.sampleRate * 2;
      const rotorBuf = ctx.createBuffer(1, rotorLen, ctx.sampleRate);
      const rotorData = rotorBuf.getChannelData(0);
      let rb0 = 0;
      let rb1 = 0;
      let rb2 = 0;
      let rb3 = 0;
      for (let i = 0; i < rotorLen; i++) {
        const w = Math.random() * 2 - 1;
        rb0 = 0.9985 * rb0 + w * 0.055;
        rb1 = 0.985 * rb1 + w * 0.075;
        rb2 = 0.935 * rb2 + w * 0.11;
        rb3 = 0.82 * rb3 + w * 0.16;
        rotorData[i] = Math.max(-1, Math.min(1, (rb0 * 1.4 + rb1 * 1.0 + rb2 * 0.65 + rb3 * 0.32) * 0.62));
      }
      const rotorNoiseSrc = ctx.createBufferSource();
      rotorNoiseSrc.buffer = rotorBuf;
      rotorNoiseSrc.loop = true;

      const heliCabinFilter = ctx.createBiquadFilter();
      heliCabinFilter.type = 'lowpass';
      heliCabinFilter.frequency.value = 6200;
      heliCabinFilter.Q.value = 0.7;

      const heliMasterGain = ctx.createGain();
      heliMasterGain.gain.value = 0;
      heliCabinFilter.connect(heliMasterGain);
      heliMasterGain.connect(master);

      // Blade-pass pulse shaper: sharp aerodynamic pressure peak + trailing air wash
      const bladeLfo = ctx.createOscillator();
      bladeLfo.type = 'sawtooth';
      bladeLfo.frequency.value = 13;
      const bladeShaper = ctx.createWaveShaper();
      bladeShaper.oversample = '2x';
      const curveLen = 2048;
      const bladeCurve = new Float32Array(curveLen);
      for (let i = 0; i < curveLen; i++) {
        const u = i / (curveLen - 1);
        const attack = Math.min(1, u / 0.085);
        const smoothAttack = attack * attack * (3 - 2 * attack);
        const decay = Math.exp(-Math.max(0, u - 0.06) * 4.3);
        const vortexEcho = 0.18 * Math.exp(-Math.pow((u - 0.44) / 0.14, 2));
        bladeCurve[i] = 0.08 + 0.92 * smoothAttack * Math.min(1, decay + vortexEcho);
      }
      bladeShaper.curve = bladeCurve;
      bladeLfo.connect(bladeShaper);
      bladeLfo.start();

      // Band 1: Heavy Low-Frequency Rotor Thump ("wop-wop-wop")
      const thumpFilter = ctx.createBiquadFilter();
      thumpFilter.type = 'lowpass';
      thumpFilter.frequency.value = 155;
      thumpFilter.Q.value = 1.75;
      const thumpVca = ctx.createGain();
      thumpVca.gain.value = 0;
      const thumpDepth = ctx.createGain();
      thumpDepth.gain.value = 0.55;
      const thumpFilterMod = ctx.createGain();
      thumpFilterMod.gain.value = 210;
      bladeShaper.connect(thumpDepth);
      thumpDepth.connect(thumpVca.gain);
      bladeShaper.connect(thumpFilterMod);
      thumpFilterMod.connect(thumpFilter.frequency);
      rotorNoiseSrc.connect(thumpFilter);
      thumpFilter.connect(thumpVca);
      thumpVca.connect(heliCabinFilter);

      // Sub-bass pressure punch synchronized to blade pass (ensures weighty rotor thump)
      const rotorSubOsc = ctx.createOscillator();
      rotorSubOsc.type = 'sine';
      rotorSubOsc.frequency.value = 64;
      const rotorSubVca = ctx.createGain();
      rotorSubVca.gain.value = 0;
      const rotorSubDepth = ctx.createGain();
      rotorSubDepth.gain.value = 0.07;
      bladeShaper.connect(rotorSubDepth);
      rotorSubDepth.connect(rotorSubVca.gain);
      rotorSubOsc.connect(rotorSubVca);
      rotorSubVca.connect(heliCabinFilter);
      rotorSubOsc.start();

      // Band 2: Mid-Range Blade Slap / Air Slice (BVI slap during climb & cruise)
      const slapFilter = ctx.createBiquadFilter();
      slapFilter.type = 'bandpass';
      slapFilter.frequency.value = 520;
      slapFilter.Q.value = 1.3;
      const slapVca = ctx.createGain();
      slapVca.gain.value = 0;
      const slapDepth = ctx.createGain();
      slapDepth.gain.value = 0.34;
      const slapFilterMod = ctx.createGain();
      slapFilterMod.gain.value = 280;
      bladeShaper.connect(slapDepth);
      slapDepth.connect(slapVca.gain);
      bladeShaper.connect(slapFilterMod);
      slapFilterMod.connect(slapFilter.frequency);
      rotorNoiseSrc.connect(slapFilter);
      slapFilter.connect(slapVca);
      slapVca.connect(heliCabinFilter);

      // Band 3: High-Speed Tail Rotor Anti-Torque Whir (~3.1x main blade pass)
      const tailLfo = ctx.createOscillator();
      tailLfo.type = 'triangle';
      tailLfo.frequency.value = 42;
      const tailDepth = ctx.createGain();
      tailDepth.gain.value = 0.09;
      const tailVca = ctx.createGain();
      tailVca.gain.value = 0.11;
      tailLfo.connect(tailDepth);
      tailDepth.connect(tailVca.gain);
      tailLfo.start();

      const tailFilter = ctx.createBiquadFilter();
      tailFilter.type = 'bandpass';
      tailFilter.frequency.value = 440;
      tailFilter.Q.value = 2.4;
      rotorNoiseSrc.connect(tailFilter);
      tailFilter.connect(tailVca);
      tailVca.connect(heliCabinFilter);

      rotorNoiseSrc.start();

      // Band 4: Gas-Turbine Exhaust Rumble + Compressor / Gearbox Spool Whine
      const turbOsc = ctx.createOscillator();
      turbOsc.type = 'sawtooth';
      turbOsc.frequency.value = 92;
      const turbFilter = ctx.createBiquadFilter();
      turbFilter.type = 'lowpass';
      turbFilter.frequency.value = 230;
      turbFilter.Q.value = 1.2;
      const turbGain = ctx.createGain();
      turbGain.gain.value = 0;
      turbOsc.connect(turbFilter);
      turbFilter.connect(turbGain);
      turbGain.connect(heliCabinFilter);
      turbOsc.start();

      const whineOsc = ctx.createOscillator();
      whineOsc.type = 'sine';
      whineOsc.frequency.value = 1120;
      const whineFilter = ctx.createBiquadFilter();
      whineFilter.type = 'bandpass';
      whineFilter.frequency.value = 1180;
      whineFilter.Q.value = 2.2;
      const whineGain = ctx.createGain();
      whineGain.gain.value = 0;
      whineOsc.connect(whineFilter);
      whineFilter.connect(whineGain);
      whineGain.connect(heliCabinFilter);
      whineOsc.start();

      this.heliMasterGain = heliMasterGain;
      this.heliCabinFilter = heliCabinFilter;
      this.heliBladeLfo = bladeLfo;
      this.heliTailLfo = tailLfo;
      this.heliThumpFilter = thumpFilter;
      this.heliSlapFilter = slapFilter;
      this.heliTailFilter = tailFilter;
      this.heliThumpDepth = thumpDepth;
      this.heliSlapDepth = slapDepth;
      this.heliTailVca = tailVca;
      this.heliRotorSubOsc = rotorSubOsc;
      this.heliSubDepth = rotorSubDepth;
      this.heliTurbineOsc = turbOsc;
      this.heliTurbineGain = turbGain;
      this.heliWhineOsc = whineOsc;
      this.heliWhineFilter = whineFilter;
      this.heliWhineGain = whineGain;

      this.unlocked = true;
    } catch {
      // Headless or audio-restricted browser
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.44, this.ctx.currentTime, 0.04);
    }
  }

  public silenceLoops(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineGain?.gain.setTargetAtTime(0, t, 0.04);
    this.sirenGain?.gain.setTargetAtTime(0, t, 0.04);
    this.driftGain?.gain.setTargetAtTime(0, t, 0.04);
    this.rainGain?.gain.setTargetAtTime(0, t, 0.06);
    this.heliMasterGain?.gain.setTargetAtTime(0, t, 0.05);
  }

  public updateContinuous(
    dt: number,
    inVehicle: boolean,
    speedMph: number,
    sirenActive: boolean,
    radioIndex: number,
    isPlaying: boolean,
    drifting = false,
    boosting = false,
    rainIntensity = 0,
    inInterior = false,
    isElectric = false,
    heliState?: HelicopterAudioState
  ): void {
    if (!this.ctx || !this.masterGain || this.muted || !isPlaying) {
      this.silenceLoops();
      return;
    }
    const t = this.ctx.currentTime;
    const pilotingHeli = Boolean(inVehicle && heliState?.active);

    if (this.engineOsc && this.engineSubOsc && this.engineFilter && this.engineGain) {
      if (inVehicle && !pilotingHeli) {
        if (isElectric) {
          // Futuristic dual-motor EV inverter hum (smooth high-harmonic whine, no V8 chug)
          const evFreq = 185 + speedMph * 3.8 + (boosting ? 65 : 0);
          this.engineOsc.frequency.setTargetAtTime(evFreq, t, 0.045);
          this.engineSubOsc.frequency.setTargetAtTime(evFreq * 1.5, t, 0.045);
          this.engineFilter.frequency.setTargetAtTime(boosting ? 1150 : 520 + speedMph * 6.5, t, 0.05);
          this.engineGain.gain.setTargetAtTime(
            0.025 + Math.min(speedMph / 120, 1) * 0.045 + (boosting ? 0.025 : 0),
            t,
            0.05
          );
        } else {
          // Simulated 5-speed automatic transmission RPM sawtooth
          const gearBand = 24;
          const speedInGear = (speedMph % gearBand) / gearBand;
          const gearIndex = Math.min(4, Math.floor(speedMph / gearBand));
          const rpmFreq = 48 + (speedInGear * 0.72 + gearIndex * 0.14) * 95 + (boosting ? 28 : 0);
          this.engineOsc.frequency.setTargetAtTime(rpmFreq, t, 0.045);
          this.engineSubOsc.frequency.setTargetAtTime(rpmFreq * 0.5, t, 0.045);
          this.engineFilter.frequency.setTargetAtTime(boosting ? 620 : 240 + speedMph * 3.2, t, 0.05);
          this.engineGain.gain.setTargetAtTime(
            0.075 + Math.min(speedMph / 110, 1) * 0.075 + (boosting ? 0.04 : 0),
            t,
            0.05
          );
        }
      } else {
        this.engineGain.gain.setTargetAtTime(0, t, 0.06);
      }
    }

    // Real Helicopter Acoustics (active while piloting OR nearby spooling up/down)
    if (
      this.heliMasterGain &&
      this.heliCabinFilter &&
      this.heliBladeLfo &&
      this.heliTailLfo &&
      this.heliThumpFilter &&
      this.heliSlapFilter &&
      this.heliTailFilter &&
      this.heliThumpDepth &&
      this.heliSlapDepth &&
      this.heliTailVca &&
      this.heliRotorSubOsc &&
      this.heliSubDepth &&
      this.heliTurbineOsc &&
      this.heliTurbineGain &&
      this.heliWhineOsc &&
      this.heliWhineFilter &&
      this.heliWhineGain
    ) {
      if (heliState && heliState.active && heliState.rotorSpeed > 0.15 && !inInterior) {
        const rpmNorm = Math.max(0, Math.min(1, heliState.rotorSpeed / 26));
        const airNorm = Math.max(0, Math.min(1, heliState.airSpeedMph / 120));
        const climbLoad = heliState.collective > 0 ? 1 : heliState.collective < 0 ? -0.35 : 0;
        const isEvHeli = heliState.variant === 'heli_ev';
        const isExecHeli = heliState.variant === 'heli_exec';

        // Authentic blade-pass frequency:
        // 2-blade Maverick: 3.2 -> 12.8 Hz (heavy iconic Huey/Bell "wop-wop-wop")
        // 4-blade Volatus:  4.5 -> 18.8 Hz (tight executive chop)
        // 6-blade SkyVolt:  5.5 -> 24.5 Hz (smooth distributed eVTOL flutter)
        const minBpf = isEvHeli ? 5.5 : isExecHeli ? 4.5 : 3.2;
        const maxBpf = isEvHeli ? 24.5 : isExecHeli ? 18.8 : 12.8;
        const bladePassHz = minBpf + rpmNorm * (maxBpf - minBpf) + airNorm * 1.1 + climbLoad * 0.65;
        this.heliBladeLfo.frequency.setTargetAtTime(bladePassHz, t, 0.05);
        this.heliTailLfo.frequency.setTargetAtTime(bladePassHz * (isEvHeli ? 2.4 : 3.15), t, 0.05);

        // Thump & mid-range blade slap dynamics (BVI slap strengthens with collective & forward flight)
        const aeroPresence = Math.pow(rpmNorm, 0.85);
        const loadFactor = 1 + Math.max(0, climbLoad) * 0.34 + airNorm * 0.28;
        this.heliThumpFilter.frequency.setTargetAtTime(
          110 + rpmNorm * 65 + Math.max(0, climbLoad) * 45 + airNorm * 35,
          t,
          0.06
        );
        this.heliThumpDepth.gain.setTargetAtTime(
          (isEvHeli ? 0.34 : 0.72) * aeroPresence * loadFactor,
          t,
          0.05
        );

        this.heliSlapFilter.frequency.setTargetAtTime(
          (isEvHeli ? 390 : 480) + rpmNorm * 180 + airNorm * 140,
          t,
          0.06
        );
        this.heliSlapDepth.gain.setTargetAtTime(
          (isEvHeli ? 0.14 : isExecHeli ? 0.32 : 0.42) * aeroPresence * loadFactor,
          t,
          0.05
        );

        // Sub-bass pressure wave punch
        this.heliRotorSubOsc.frequency.setTargetAtTime(
          (isEvHeli ? 52 : 60) + rpmNorm * 18 + Math.max(0, climbLoad) * 8,
          t,
          0.06
        );
        this.heliSubDepth.gain.setTargetAtTime(
          (isEvHeli ? 0.025 : 0.075) * aeroPresence * loadFactor,
          t,
          0.05
        );

        // Tail rotor whir
        this.heliTailFilter.frequency.setTargetAtTime(380 + rpmNorm * 170, t, 0.06);
        this.heliTailVca.gain.setTargetAtTime((isEvHeli ? 0.02 : 0.12) * aeroPresence, t, 0.06);

        // Turboshaft gas-turbine / eVTOL motor spool (audible right away during startup/shutdown)
        const spoolPresence = Math.pow(rpmNorm, 0.45);
        if (isEvHeli) {
          this.heliTurbineOsc.type = 'sine';
          this.heliTurbineOsc.frequency.setTargetAtTime(145 + rpmNorm * 115 + Math.max(0, climbLoad) * 28, t, 0.06);
          this.heliTurbineGain.gain.setTargetAtTime(0.026 * spoolPresence, t, 0.06);
          this.heliWhineOsc.frequency.setTargetAtTime(310 + rpmNorm * 220 + airNorm * 90, t, 0.06);
          this.heliWhineFilter.frequency.setTargetAtTime(380 + rpmNorm * 240, t, 0.06);
          this.heliWhineGain.gain.setTargetAtTime(0.016 * spoolPresence, t, 0.06);
        } else {
          this.heliTurbineOsc.type = 'sawtooth';
          this.heliTurbineOsc.frequency.setTargetAtTime(
            (isExecHeli ? 96 : 82) + rpmNorm * 36 + Math.max(0, climbLoad) * 10 + airNorm * 8,
            t,
            0.06
          );
          this.heliTurbineGain.gain.setTargetAtTime((isExecHeli ? 0.042 : 0.052) * spoolPresence, t, 0.06);
          const whineFreq = (isExecHeli ? 1180 : 940) + rpmNorm * 460 + Math.max(0, climbLoad) * 85;
          this.heliWhineOsc.frequency.setTargetAtTime(whineFreq, t, 0.06);
          this.heliWhineFilter.frequency.setTargetAtTime(whineFreq, t, 0.06);
          this.heliWhineGain.gain.setTargetAtTime((isExecHeli ? 0.018 : 0.024) * spoolPresence, t, 0.06);
        }

        // First-person cockpit acoustic damping vs open external blade wash
        this.heliCabinFilter.frequency.setTargetAtTime(
          heliState.inCockpit ? 1350 : 6200,
          t,
          0.08
        );
        const masterLevel = (isEvHeli ? 0.34 : 0.56) * Math.min(1, Math.max(0, heliState.distanceGain));
        this.heliMasterGain.gain.setTargetAtTime(masterLevel, t, 0.06);
      } else {
        this.heliMasterGain.gain.setTargetAtTime(0, t, 0.08);
      }
    }

    if (this.driftGain) {
      this.driftGain.gain.setTargetAtTime(inVehicle && !pilotingHeli && drifting && speedMph > 16 ? 0.045 : 0, t, 0.04);
    }

    if (this.sirenOsc && this.sirenGain) {
      if (sirenActive) {
        const sweep = 680 + Math.sin(t * 7.5) * 210;
        this.sirenOsc.frequency.setTargetAtTime(sweep, t, 0.03);
        this.sirenGain.gain.setTargetAtTime(0.045, t, 0.05);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, t, 0.06);
      }
    }

    if (this.rainGain && this.rainFilter) {
      const rainLevel = rainIntensity * (inInterior ? 0.012 : 0.065);
      this.rainGain.gain.setTargetAtTime(rainLevel, t, 0.12);
      this.rainFilter.frequency.setTargetAtTime(
        inInterior ? 480 : 1200 + rainIntensity * 700,
        t,
        0.15
      );
    }

    // Procedural FM Radio groove when driving
    const station = RADIO_STATIONS[radioIndex];
    if (inVehicle && station && station.bpm > 0) {
      const stepDur = 60 / station.bpm / 2; // 8th-note groove
      this.radioStepTimer += dt;
      if (this.radioStepTimer >= stepDur) {
        this.radioStepTimer -= stepDur;
        this.triggerRadioNote(station.rootMidi, this.radioStep, station.id);
        this.radioStep = (this.radioStep + 1) % 16;
      }
    }
  }

  private triggerRadioNote(rootMidi: number, step: number, stationId: string): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;

    const patternBass = [0, 0, 7, 0, 3, 5, 7, 10, 0, 0, 7, 0, 10, 7, 5, 3];
    const patternLead = [12, -1, 15, 19, -1, 17, 15, -1, 12, 14, 15, -1, 19, 17, 15, 14];

    // Bass groove
    const bassInterval = patternBass[step % patternBass.length];
    const osc = this.ctx.createOscillator();
    osc.type = stationId === 'nightride' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(midiToFreq(rootMidi + bassInterval), t);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(stationId === 'vinewood' ? 950 : 620, t);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.07, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.24);

    // Lead synth accent
    const leadInterval = patternLead[step % patternLead.length];
    if (leadInterval >= 0) {
      const lOsc = this.ctx.createOscillator();
      lOsc.type = stationId === 'los_solis' ? 'sine' : 'square';
      lOsc.frequency.setValueAtTime(midiToFreq(rootMidi + leadInterval + 12), t);
      const lGain = this.ctx.createGain();
      lGain.gain.setValueAtTime(0.025, t);
      lGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      lOsc.connect(lGain);
      lGain.connect(this.masterGain);
      lOsc.start(t);
      lOsc.stop(t + 0.18);
    }
  }

  public processEvents(events: readonly SimEvent[]): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === 'shoot') {
        this.playWeaponShot(ev.weaponId ?? 'pistol');
      } else if (ev.type === 'explosion') {
        this.playExplosion();
      } else if (ev.type === 'pickup') {
        this.playChime(880, 1320, 0.12);
      } else if (ev.type === 'mission_complete') {
        this.playMissionFanfare();
      } else if (ev.type === 'enter_vehicle') {
        this.playChime(180, 240, 0.08);
      } else if (ev.type === 'wasted') {
        this.playWastedDrop();
      } else if (ev.type === 'jump') {
        this.playChime(210, 340, 0.07);
      } else if (ev.type === 'horn') {
        this.playCarHorn();
      } else if (ev.type === 'door_open') {
        this.playDoorOpen();
      } else if (ev.type === 'elevator_chime') {
        this.playElevatorChime();
      }
    }
  }

  public playTrainHorn(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const freqs = [277.18, 349.23, 440.0];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(760, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.055, t + 0.06);
      gain.gain.setValueAtTime(0.05, t + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.95);
    }
  }

  private playWeaponShot(weaponId: WeaponId): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const pitchJitter = 0.92 + Math.random() * 0.16;

    if (weaponId === 'fists') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(170 * pitchJitter, t);
      osc.frequency.exponentialRampToValueAtTime(55, t + 0.09);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.11);
      return;
    }

    // Noise burst + punch transient
    const dur = weaponId === 'rpg' ? 0.35 : weaponId === 'pistol' ? 0.11 : 0.08;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = (weaponId === 'rpg' ? 420 : 1250) * pitchJitter;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(weaponId === 'smg' ? 0.18 : 0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    noise.start(t);
  }

  private playExplosion(): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.55);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.58);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.6);
  }

  private playChime(f1: number, f2: number, dur: number): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f1, t);
    osc.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.05);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.06);
  }

  private playMissionFanfare(): void {
    if (!this.ctx || !this.masterGain) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime + idx * 0.09;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  private playWastedDrop(): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.85);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.92);
  }

  private playCarHorn(): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.085, t + 0.02);
    g.gain.setValueAtTime(0.08, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.27);
    filter.connect(g);
    g.connect(this.masterGain);

    [415, 523.25].forEach((freq) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playPhoneTone(kind: 'tap' | 'ring' | 'confirm' | 'alert'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (kind === 'tap') {
      this.playChime(920, 1140, 0.045);
    } else if (kind === 'confirm') {
      this.playChime(587.33, 880, 0.14);
    } else if (kind === 'alert') {
      this.playChime(440, 320, 0.14);
    } else {
      // Classic iFruit twin-tone dial chirp
      [440, 480].forEach((freq) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.06, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.3);
      });
    }
  }

  private playDoorOpen(): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    // Metallic latch handle click
    const latch = this.ctx.createOscillator();
    latch.type = 'triangle';
    latch.frequency.setValueAtTime(520, t);
    latch.frequency.exponentialRampToValueAtTime(160, t + 0.055);
    const latchG = this.ctx.createGain();
    latchG.gain.setValueAtTime(0.18, t);
    latchG.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    latch.connect(latchG);
    latchG.connect(this.masterGain);
    latch.start(t);
    latch.stop(t + 0.07);

    // Filtered air-whoosh hinge swing over 0.35s
    const dur = 0.34;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      ch[i] = (Math.random() * 2 - 1) * env * 0.45;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340, t + 0.05);
    filter.frequency.exponentialRampToValueAtTime(140, t + 0.38);
    const swingG = this.ctx.createGain();
    swingG.gain.setValueAtTime(0.08, t + 0.05);
    swingG.gain.exponentialRampToValueAtTime(0.001, t + 0.39);
    noise.connect(filter);
    filter.connect(swingG);
    swingG.connect(this.masterGain);
    noise.start(t + 0.05);
  }

  private playElevatorChime(): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    [659.25, 880].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = t + idx * 0.12;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.32);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.34);
    });
  }

  public dispose(): void {
    this.silenceLoops();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
