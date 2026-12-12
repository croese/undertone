/** Loads the VexFlow renderer once (a separate chunk); later staffs reuse the module. */
type Renderer = typeof import('./renderStaff');
let rendererPromise: Promise<Renderer> | null = null;

export function loadStaffRenderer(): Promise<Renderer> {
  rendererPromise ??= import('./renderStaff');
  return rendererPromise;
}
