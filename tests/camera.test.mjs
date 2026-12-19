import test from 'node:test';
import assert from 'node:assert/strict';
import { ChaseCamera } from '../src/lib/chaseCamera.ts';

function fixture() {
  const canvas = Object.assign(new EventTarget(), {
    clientWidth: 1200, clientHeight: 800,
    setPointerCapture() {}, hasPointerCapture() { return false; },
  });
  const view = { bearing: 0, pitch: 0, zoom: 0, center: [0,0] };
  const camera = new ChaseCamera({
    getCanvas: () => canvas, getMaxZoom: () => 22,
    getCenter: () => ({lng: view.center[0],lat: view.center[1]}),
    getBearing: () => view.bearing, getPitch: () => view.pitch, getZoom: () => view.zoom,
    jumpTo: options => Object.assign(view,options),
  });
  function settle(keys = '', speed = 0) {
    for (let i=0;i<90;i++) camera.follow(35.505,38.726,0,speed,new Set(keys),1/60);
  }
  function pointer(name,x) {
    canvas.dispatchEvent(Object.assign(new Event(name),{button:0,pointerId:1,clientX:x,clientY:200}));
  }
  settle();
  return { camera, canvas, view, settle, pointer };
}

test('glances are temporary and keep the car in front of the camera', () => {
  const {camera, view, settle} = fixture();
  settle('q',12);
  assert.ok(Math.abs(view.bearing+90)<0.01 && view.center[0]<35.505);
  settle('e',12);
  assert.ok(Math.abs(view.bearing-90)<0.01 && view.center[0]>35.505);
  settle('c',12);
  assert.ok(Math.abs(Math.abs(view.bearing)-180)<0.01 && view.center[1]<38.726);
  settle();
  assert.ok(Math.abs(view.bearing)<0.01 && view.center[1]>38.726);
  camera.dispose();
});

test('drag holds while parked, recentres on driving, and zoom resets', () => {
  const {camera,canvas,view,settle,pointer} = fixture();
  const zoom = view.zoom;
  pointer('pointerdown',600);
  pointer('pointermove',355);
  pointer('lostpointercapture',355);
  settle();
  assert.ok(Math.abs(view.bearing-90)<0.01);
  settle('',9);
  assert.ok(Math.abs(view.bearing)<0.01);
  const zoomIn = () => canvas.dispatchEvent(Object.assign(new Event('wheel'),{deltaMode:0,deltaY:-200}));
  zoomIn();
  settle();
  assert.ok(view.zoom>zoom);
  camera.reset();
  settle();
  assert.equal(view.zoom,zoom);
  camera.dispose();
  zoomIn();
  settle();
  assert.equal(view.zoom,zoom);
});

test('landmark view frames the tower until the car moves', () => {
  const { camera, view, settle } = fixture();
  const pitch = view.pitch;
  camera.lookTowards(Math.PI / 6);
  settle();
  assert.ok(view.pitch > pitch && Math.abs(view.bearing - 30) < 0.01);
  settle('', 5);
  assert.ok(Math.abs(view.bearing) < 0.01 && Math.abs(view.pitch - pitch) < 0.01);
  camera.dispose();
});
