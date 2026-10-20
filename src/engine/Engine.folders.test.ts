import { describe, it, expect } from 'vitest';
import { Engine } from './Engine';
import {
  createDefaultProject,
  type Project,
  type SequenceEntry,
} from '../shared/types';

function projectWithSequence(sequence: SequenceEntry[]): Project {
  const p = createDefaultProject();
  p.shows = [{ id: 'show1', name: 'Show 1', sequence }];
  return p;
}

function makeEngine() {
  const clock = { now: 0 };
  const engine = new Engine({ send: () => {}, nowFn: () => clock.now });
  return { engine, clock };
}

describe('folders', () => {
  it('addFolder appends a folder', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.addFolder('Act 1');
    const folders = engine.getProject().folders ?? [];
    expect(folders).toHaveLength(1);
    expect(folders[0].name).toBe('Act 1');
  });

  it('setShowFolder moves a show into / out of a folder', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.addFolder('F');
    const folderId = engine.getProject().folders![0].id;
    engine.setShowFolder('show1', folderId);
    expect(engine.getProject().shows[0].folderId).toBe(folderId);
    engine.setShowFolder('show1', null);
    expect(engine.getProject().shows[0].folderId).toBeUndefined();
  });

  it('setShowFolder ignores a non-existent folder id', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.setShowFolder('show1', 'nope');
    expect(engine.getProject().shows[0].folderId).toBeUndefined();
  });

  it('deleteFolder moves contained shows back to root (non-destructive)', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.addFolder('F');
    const folderId = engine.getProject().folders![0].id;
    engine.setShowFolder('show1', folderId);
    engine.deleteFolder(folderId);
    expect(engine.getProject().folders).toBeUndefined();
    expect(engine.getProject().shows).toHaveLength(1);
    expect(engine.getProject().shows[0].folderId).toBeUndefined();
  });

  it('folder operations are blocked in show mode', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.setMode('show');
    engine.addFolder('F');
    expect(engine.getProject().folders ?? []).toHaveLength(0);
  });
});
