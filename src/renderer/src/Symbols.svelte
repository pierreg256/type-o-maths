<script lang="ts">
  import { renderMath } from '@render/math'
  import { CATALOG, CATEGORIES, previewOf, type Category, type LatexEntry } from './editor/catalog'

  interface Props {
    onInsert: (entry: LatexEntry) => void
    onClose: () => void
  }
  let { onInsert, onClose }: Props = $props()

  function readCategory(): Category {
    try {
      const saved = localStorage.getItem('symbols-category') as Category | null
      return saved && CATEGORIES.includes(saved) ? saved : CATEGORIES[0]
    } catch {
      return CATEGORIES[0]
    }
  }

  let category = $state<Category>(readCategory())

  // Rendered once: the catalog does not change.
  const tiles = CATALOG.filter((entry) => entry.palette !== false).map((entry) => ({
    entry,
    html: renderMath(previewOf(entry), false).html
  }))
  const visible = $derived(tiles.filter((tile) => tile.entry.category === category))

  function select(next: Category): void {
    category = next
    try {
      localStorage.setItem('symbols-category', next)
    } catch {
      // Not remembered: fine.
    }
  }
</script>

<div class="symbols" role="region" aria-label="Symbols">
  <div class="symbols-header">
  <div class="symbols-tabs" role="tablist" aria-label="Symbol categories">
    {#each CATEGORIES as name (name)}
      <button
        role="tab"
        id={'symbols-tab-' + name}
        aria-controls="symbols-panel"
        tabindex={category === name ? 0 : -1}
        onkeydown={(event) => {
          const offset = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
          if (!offset) return
          event.preventDefault()
          const next = CATEGORIES[(CATEGORIES.indexOf(name) + offset + CATEGORIES.length) % CATEGORIES.length]
          select(next)
          document.getElementById('symbols-tab-' + next)?.focus()
        }}
        aria-selected={category === name}
        class:active={category === name}
        onmousedown={(event) => event.preventDefault()}
        onclick={() => select(name)}>{name}</button
      >
    {/each}
  </div>
    <button class="bar-button symbols-close" aria-label="Close symbols" title="Close (⌘⇧P)" onmousedown={(e) => e.preventDefault()} onclick={onClose}
      >×</button
    >
  </div>
  <div class="symbols-grid" role="tabpanel" id="symbols-panel" aria-labelledby={'symbols-tab-' + category}>
    {#each visible as tile (tile.entry.label + tile.entry.insert)}
      <button
        class="tile"
        title="{tile.entry.label} — {tile.entry.detail}"
        aria-label="{tile.entry.detail} ({tile.entry.label})"
        onmousedown={(event) => event.preventDefault()}
        onclick={() => onInsert(tile.entry)}
      >
        <!-- eslint-disable-next-line svelte/no-at-html-tags -->
        {@html tile.html}
      </button>
    {/each}
  </div>
</div>
