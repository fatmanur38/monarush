export const MAX_SPEED = 500 / 3.6;
const WHEELBASE = 2.58;
const MAX_SLIP = 0.83; // arcade spin assist, radians
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const approach = (value: number, target: number, rate: number, dt: number) =>
  target + (value - target) * Math.exp(-rate * dt);
const slow = (v: number, amount: number) => Math.sign(v) * Math.max(0, Math.abs(v) - amount);

export interface DriveInput {
  throttle: boolean;
  brake: boolean;
  steer: number;
  handbrake: boolean;
}

export function stopped(heading = 0) {
  return {
    heading, // clockwise from north, radians
    speed: 0, // signed m/s along the direction of travel
    steering: 0,
    wheelAngle: 0,
    yawRate: 0,
    slip: 0, // body heading minus the rolling direction
    rearLock: 0,
    reverseDelay: 0,
    braking: false,
  };
}
export type Motion = ReturnType<typeof stopped>;

type RaceTuning = {
  maxSpeedMultiplier: number;
  accelerationMultiplier: number;
  gripMultiplier: number;
};

// Per controller, outside the pose copied to the network and reset at the grid.
const raceTuning = new WeakMap<Motion, RaceTuning>();
export function tuneForRace(s: Motion, tuning?: RaceTuning) {
  if (tuning) raceTuning.set(s, tuning);
  else raceTuning.delete(s);
  return () => {
    if (raceTuning.get(s) === tuning) raceTuning.delete(s);
  };
}

export function topSpeed(s: Motion) {
  return MAX_SPEED * (raceTuning.get(s)?.maxSpeedMultiplier ?? 1);
}

export function driftAngle(s: Motion) {
  return s.speed > 5 && Math.abs(s.slip) > 0.16 ? Math.round(Math.abs(s.slip) * 180 / Math.PI) : 0;
}

/** Integrate in small steps. The wheels point the body, tyre grip redirects momentum. */
export function drive(s: Motion, input: DriveInput, dt: number) {
  const { throttle, brake, steer, handbrake } = input;
  const tuning = raceTuning.get(s);
  const v = Math.abs(s.speed);
  s.steering = approach(s.steering, steer, steer === 0 ? 13 : steer * s.steering < 0 ? 12 : 7, dt);
  s.rearLock = approach(s.rearLock, handbrake && s.speed > 5 ? 1 : 0, handbrake ? 16 : 6, dt);

  // Braking to a stop leaves a short window to release S before reversing.
  s.braking = handbrake || (brake && s.speed > 0) || (throttle && s.speed < 0);
  if (!brake) s.reverseDelay = 0;
  if (brake && s.speed > 0) s.reverseDelay = 0.24;
  else s.reverseDelay = Math.max(0, s.reverseDelay - dt);
  if ((brake && s.speed > 0) || (throttle && s.speed < 0) || (brake && throttle)) {
    s.speed = slow(s.speed, 15 * dt);
  } else if (handbrake && (!throttle || s.speed < 5)) {
    s.speed = slow(s.speed, 9 * dt);
  } else if (throttle) {
    const power = 9.6 * (tuning?.accelerationMultiplier ?? 1) / (1 + v / 50);
    s.speed += (handbrake ? power * 0.52 - 5 : power) * dt;
  } else if (brake && !s.reverseDelay) {
    s.speed -= 4.5 * dt;
  } else {
    s.speed = slow(s.speed, (1.65 + v * 0.035 + v * v * 0.0007) * dt);
  }
  s.speed = slow(Math.max(-7, Math.min(topSpeed(s), s.speed)), Math.abs(s.slip) * 0.22 * v * dt);

  // Bicycle steering with progressively less lock as speed rises.
  const lock = Math.atan(0.67 / (1 + (v / 10) ** 2));
  s.wheelAngle = s.steering * lock;
  const yaw = s.speed / WHEELBASE * Math.tan(s.wheelAngle);
  s.yawRate = approach(s.yawRate, yaw * (1 + 0.68 * s.rearLock), 12, dt);
  const turn = s.yawRate * clamp01(v / 1.5) * dt;

  // A locked rear axle loses lateral grip. On release the chassis also
  // straightens into the slide so a tap doesn't fling the car across the road.
  const grip = (16 - 14.5 * s.rearLock) * (tuning?.gripMultiplier ?? 1);
  const freeSlip = s.slip + turn;
  s.slip = Math.max(-MAX_SLIP, Math.min(MAX_SLIP, freeSlip * Math.exp(-grip * dt)));
  const assist = 0.65 * (1 - s.rearLock) * (1 - Math.abs(s.steering));
  s.heading += turn - (freeSlip - s.slip) * assist;
  if (!s.speed) s.yawRate = s.slip = 0;
}

/** Against a building, lose the speed that points into the wall. The normal
 * points into it. Shallow scrapes also turn the nose along the wall. */
export function hitWall(s: Motion, nx: number, ny: number, dt: number) {
  const course = s.heading - s.slip;
  const direction = Math.sign(s.speed);
  const into = (Math.sin(course) * nx + Math.cos(course) * ny) * direction;
  if (into <= 0) return;
  s.speed *= Math.exp(-(0.4 + 60 * into ** 2) * dt);
  if (into > 0.6) return;
  const side = (Math.cos(course) * nx - Math.sin(course) * ny) * direction;
  s.heading -= Math.sign(side) * Math.asin(into) * (1 - Math.exp(-5 * dt));
}
