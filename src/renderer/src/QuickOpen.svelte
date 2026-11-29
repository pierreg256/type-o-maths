<script lang="ts">
  import { onMount, tick } from 'svelte'
  import type { SearchResult } from '@shared/api'

  interface Props {
    hasLibrary: boolean
    onOpen: (path: string) => void
    onClose: () => void
  }
  let { hasLibrary, onOpen, onClose }: Props = $props()

  let query = $state('')
  let results = $state<SearchResult[]>([])
  let selected = $state(0)
  let input: HTMLInputElement
  let list = $state<HTMLElement | undefined>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let request = 0

  async function search(): Promise<void> {
    const id = ++request
    const found = await window.api.searchLibrary(query)
    if (id !== request) return
    results = found
    selected = 0
  }

  function onInput(): void {
    clearTimeout(timer)
    timer = setTimeout(() => void search(), 80)
  }

  async function move(delta: number): Promise<void> {
    if (results.length === 0) return
    selected = (selected + delta + results.length) % results.length
    await tick()
    list?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }

  function onKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      void move(1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      void move(-1)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const result = results[selected]
      if (result) onOpen(result.path)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
    }
  }

  onMount(() => {
    input.focus()
    if (hasLibrary) void search()
  })
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="quick-backdrop" onclick={onClose}>
  <div
    class="quick"
    role="dialog"
    aria-modal="true"
    aria-label="Find exercise"
    tabindex="-1"
    onclick={(e) => e.stopPropagation()}
  >
    <input
      bind:this={input}
      bind:value={query}
      oninput={onInput}
      onkeydown={onKey}
      placeholder={hasLibrary ? 'Find an exercise by name, title or content…' : 'Choose a library folder first'}
      aria-label="Search"
      aria-controls="quick-results"
      disabled={!hasLibrary}
    />
    {#if hasLibrary}
      <ul id="quick-results" class="quick-results" role="listbox" bind:this={list}>
        {#each results as result, i (result.path)}
          <li
            role="option"
            aria-selected={i === selected}
            onmouseenter={() => (selected = i)}
            onmousedown={(e) => {
              e.preventDefault()
              onOpen(result.path)
            }}
          >
            <div class="quick-line">
              <span class="quick-name">{result.name}</span>
              {#if result.chapter}<span class="quick-chapter">{result.chapter}</span>{/if}
            </div>
            {#if result.snippet}
              <div class="quick-detail">{result.snippet}</div>
            {:else if result.title && result.title !== result.name}
              <div class="quick-detail">{result.title}</div>
            {/if}
          </li>
        {/each}
        {#if results.length === 0}
          <li class="quick-none" role="option" aria-selected="false">No exercise matches “{query}”.</li>
        {/if}
      </ul>
    {/if}
  </div>
</div>
