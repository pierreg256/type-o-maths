<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import markdownIt from 'markdown-it'
  import type { UpdateInfo } from '@shared/api'

  interface Props {
    update: UpdateInfo
    /** Download progress, in bytes. */
    received: number
    total: number
    onClose: () => void
    beforeInstall: () => Promise<boolean>
  }
  let { update, received, total, onClose, beforeInstall }: Props = $props()

  type Phase = 'available' | 'downloading' | 'ready' | 'error'

  // Starts from where the update was when the dialog opened.
  let phase = $state<Phase>(untrack(() => (update.downloaded ? 'ready' : 'available')))
  let error = $state('')
  let installing = $state(false)
  let dialog: HTMLDivElement

  const notes = $derived(markdownIt({ html: false, linkify: false }).render(update.notes || ''))
  const percent = $derived(total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0)

  function message(err: unknown): string {
    const text = err instanceof Error ? err.message : String(err)
    return text.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
  }

  async function download(): Promise<void> {
    phase = 'downloading'
    error = ''
    try {
      await window.api.downloadUpdate()
      phase = 'ready'
    } catch (err) {
      error = message(err)
      phase = 'error'
    }
  }

  async function install(): Promise<void> {
    try {
      if (installing) return
      installing = true
      error = ''
      if (await beforeInstall()) await window.api.installUpdate()
    } catch (err) {
      error = message(err)
    } finally {
      installing = false
    }
  }

  function onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape' && phase !== 'downloading' && !installing) onClose()
    if (event.key !== 'Tab') return
    const buttons = [...dialog.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]')]
    const index = buttons.indexOf(document.activeElement as HTMLElement)
    if (index < 0 || (event.shiftKey ? index === 0 : index === buttons.length - 1)) {
      event.preventDefault()
      buttons[event.shiftKey ? buttons.length - 1 : 0]?.focus()
    }
  }

  onMount(() => dialog.focus())
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="modal-backdrop" onclick={() => phase !== 'downloading' && !installing && onClose()}>
  <div
    class="modal update"
    role="dialog"
    aria-modal="true"
    aria-labelledby="update-title"
    tabindex="-1"
    bind:this={dialog}
    onkeydown={onKey}
    onclick={(e) => e.stopPropagation()}
  >
    <h2 id="update-title">Type-o-maths {update.version} is available</h2>
    <p class="update-current">You have version {update.currentVersion}.</p>

    {#if update.notes}
      <div class="update-notes">{@html notes}</div>
    {/if}

    {#if phase === 'downloading'}
      <div class="update-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent}>
        <div class="update-bar" style:width="{percent}%"></div>
      </div>
      <p class="update-hint">Downloading… {percent} %</p>
    {:else if phase === 'ready'}
      {#if update.platform === 'mac'}
        <p class="update-hint">
          Type-o-maths will quit and the installer window will open. Drag <strong>Type-o-maths</strong> onto the
          <strong>Applications</strong> folder, choose <strong>Replace</strong>, then open Type-o-maths again.
        </p>
      {:else}
        <p class="update-hint">Type-o-maths will quit and the installer will start. Your work is saved first.</p>
      {/if}
    {/if}
    {#if error}
      <p class="update-error" role="alert">{error}</p>
    {/if}

    <div class="modal-actions">
      {#if phase !== 'downloading'}
        <button class="secondary" disabled={installing} onclick={onClose}>Later</button>
      {/if}
      {#if !update.canInstall}
        <button class="primary" onclick={() => void window.api.openUpdatePage()}>Open the download page</button>
      {:else if phase === 'available' || phase === 'error'}
        <button class="primary" onclick={download}>{phase === 'error' ? 'Try again' : 'Download update'}</button>
      {:else if phase === 'ready'}
        <button class="primary" disabled={installing} onclick={install}>
          {update.platform === 'mac' ? 'Quit and open installer' : 'Quit and install'}
        </button>
      {/if}
    </div>
  </div>
</div>
