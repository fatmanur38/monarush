import { feed, faces } from '../../market/billboards/feed';
import { MercatorCoordinate, type CustomLayerInterface } from 'maplibre-gl';
import * as T from 'three';
import { gates, pose, localPosition } from '../../race/track';
import { models } from './model';

export function billboardLayer(driver: {
  lng: number;
  lat: number;
  heading: number;
}): CustomLayerInterface {
  const origin = MercatorCoordinate.fromLngLat(pose(gates[0]));
  const unit = origin.meterInMercatorCoordinateUnits();
  const matrix = new T.Matrix4()
    .makeTranslation(origin.x, origin.y, 0)
    .scale(new T.Vector3(unit, -unit, unit));
  const camera = new T.Camera();
  let boards: ReturnType<typeof models>;
  let unsubscribe: () => void;
  let renderer: T.WebGLRenderer;
  return {
    id: 'sivas-billboards',
    type: 'custom',
    renderingMode: '3d',
    onAdd(map, context) {
      renderer = new T.WebGLRenderer({ canvas: map.getCanvas(), context });
      renderer.autoClear = false;
      boards = models(() => map.triggerRepaint());
      const sync = () => {
        const { rows, now } = feed.get();
        boards.update(faces(rows, now));
      };
      unsubscribe = feed.subscribe(sync);
      sync();
    },
    render(_, args) {
      const pos = localPosition(driver);
      let visible = false;
      for (const {
        group,
        site: { position: p },
      } of boards.panels) {
        group.visible = (p.x - pos.x) ** 2 + (p.y - pos.y) ** 2 < 220 ** 2;
        visible ||= group.visible;
      }
      if (!visible) return;
      camera.projectionMatrix
        .fromArray(args.defaultProjectionData.mainMatrix)
        .multiply(matrix);
      renderer.resetState();
      renderer.render(boards.scene, camera);
    },
    onRemove() {
      unsubscribe();
      boards.dispose();
      renderer.dispose();
    },
  };
}
