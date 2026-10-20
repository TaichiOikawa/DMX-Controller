import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { StageLayout, VisualizerFixture } from '../../../shared/types';
import { createDefaultVisualizerProfileLibrary } from '../../../shared/visualizerProfiles';
import { updateVisualizerInstances } from './sceneInstances';
import { createStageSurfaces } from './stageGeometry';

const FIXTURE_COUNT = 170;

describe('3D Visualizer batch updates', () => {
  it.each([0, 64])('keeps fixture positions, colors and receiver slots independent with %s obstacles', obstacleCount => {
    const profile = createDefaultVisualizerProfileLibrary().profiles[1];
    const fixtures: VisualizerFixture[] = Array.from({ length: FIXTURE_COUNT }, (_, index) => ({
      id: `fixture-${index}`,
      name: `Fixture ${index + 1}`,
      profileId: profile.id,
      startChannel: index * 3,
      positionM: { x: (index % 17) * 0.5 - 4, y: 4, z: Math.floor(index / 17) * 0.5 + 1 },
      mountRotationDeg: { x: 0, y: 0, z: 0 },
      staticParameters: structuredClone(profile.defaultStaticParameters),
    }));
    const stage: StageLayout = {
      widthM: 10,
      depthM: 8,
      heightM: 5,
      profiles: [profile],
      fixtures,
      obstacles: Array.from({ length: obstacleCount }, (_, i) => ({ id: `box-${i}`, name: 'box', positionM: { x: (i % 8) - 4, y: 0.5, z: Math.floor(i / 8) }, sizeM: { x: 0.5, y: 1, z: 0.5 } })),
    };
    const surfaces = createStageSurfaces(stage);
    const material = new MeshBasicMaterial();
    const body = new InstancedMesh(new BoxGeometry(), material, FIXTURE_COUNT);
    const beam = new InstancedMesh(new BoxGeometry(), material, FIXTURE_COUNT);
    const marker = new InstancedMesh(new BoxGeometry(), material, FIXTURE_COUNT * surfaces.length);
    const outputFrame = Array<number>(512).fill(0);
    fixtures.forEach((_, index) => outputFrame.splice(index * 3, 3, index, 255 - index, 64));
    const matrix = new Matrix4();
    const color = new Color();
    const originalStage = structuredClone(stage);

    const updateAll = () => {
      let markerOffset = 0;
      return fixtures.map((fixture, index) => {
        const offset = markerOffset;
        const count = updateVisualizerInstances(
          fixture,
          profile,
          outputFrame,
          index,
          stage,
          body,
          beam,
          marker,
          matrix,
          color,
          0,
          surfaces,
          undefined,
          markerOffset,
        );
        markerOffset += count;
        return { offset, count };
      });
    };

    try {
      const slots = updateAll();
      const origins = marker.geometry.getAttribute('coneOrigin');
      fixtures.forEach((fixture, index) => {
        body.getMatrixAt(index, matrix);
        expect(new Vector3().setFromMatrixPosition(matrix).toArray()).toEqual([
          fixture.positionM.x, fixture.positionM.y, fixture.positionM.z,
        ]);
        beam.getColorAt(index, color);
        expect(color.r).toBeCloseTo(index / 255);
        expect(color.g).toBeCloseTo((255 - index) / 255);
        expect(color.b).toBeCloseTo(64 / 255);
        const { offset, count } = slots[index];
        expect(count).toBeGreaterThan(0);
        expect(offset + count).toBeLessThanOrEqual(marker.instanceMatrix.count);
        for (let slot = offset; slot < offset + count; slot++) {
          // Check after the entire batch so a later fixture cannot silently overwrite an earlier one.
          expect([origins.getX(slot), origins.getY(slot), origins.getZ(slot)]).toEqual([
            fixture.positionM.x, fixture.positionM.y, fixture.positionM.z,
          ]);
          marker.getColorAt(slot, color);
          expect(color.r).toBeCloseTo(index / 255);
          expect(color.g).toBeCloseTo((255 - index) / 255);
          expect(color.b).toBeCloseTo(64 / 255);
        }
      });

      outputFrame.fill(0);
      const darkSlots = updateAll();
      expect(darkSlots).toEqual(slots);
      fixtures.forEach((_, index) => {
        beam.getColorAt(index, color);
        expect(color.toArray()).toEqual([0, 0, 0]);
        const { offset, count } = darkSlots[index];
        for (let slot = offset; slot < offset + count; slot++) {
          marker.getColorAt(slot, color);
          expect(color.toArray()).toEqual([0, 0, 0]);
        }
      });
      expect(stage).toEqual(originalStage);
    } finally {
      for (const mesh of [body, beam, marker]) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
      material.dispose();
    }
  });
});
