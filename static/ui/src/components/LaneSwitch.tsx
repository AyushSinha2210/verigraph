/** Demo and real results never appear in one view, so the reader picks which set to look at. */
export function LaneSwitch({ demo, onChange }: { demo: boolean; onChange: (demo: boolean) => void }) {
  return (
    <div class="switch" role="group" aria-label="Data shown">
      <button type="button" aria-pressed={!demo} onClick={() => onChange(false)}>
        Your project
      </button>
      <button type="button" aria-pressed={demo} onClick={() => onChange(true)}>
        Demo data
      </button>
    </div>
  );
}
