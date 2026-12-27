import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { PrefsProvider } from '@/lib/prefs';
import { fieldDb } from '@/lib/field/db';
import { CatalogForm } from './CatalogForm';

beforeEach(async () => {
  localStorage.clear();
  await Promise.all(fieldDb.tables.map(table => table.clear()));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function openForm(onSaved = vi.fn()) {
  const form = render(<PrefsProvider><CatalogForm companyId="synthetic-company"
    onSaved={onSaved} onCancel={vi.fn()} /></PrefsProvider>);
  fireEvent.change(screen.getByLabelText('البيان *'), { target: { value: 'Synthetic item without code' } });
  return { form: form.container.querySelector('form')!, onSaved };
}

it('admits only one catalog save from two rapid submit events with no code', async () => {
  const { form, onSaved } = openForm();
  await act(async () => {
    fireEvent.submit(form);
    fireEvent.submit(form);
    // Read behind both submitted write transactions so an early callback cannot mask a duplicate.
    await fieldDb.transaction('r', fieldDb.catalog, () => fieldDb.catalog.toArray());
  });
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(await fieldDb.catalog.count()).toBe(1);
  expect(onSaved).toHaveBeenCalledTimes(1);
});

it('allows a retry after a failed catalog write without losing the entered description', async () => {
  const { form, onSaved } = openForm();
  vi.spyOn(fieldDb.catalog, 'add').mockRejectedValueOnce(new Error('Synthetic storage failure'));
  fireEvent.submit(form);
  await screen.findByRole('alert');
  expect(screen.getByRole('alert')).toHaveTextContent('Synthetic storage failure');
  expect(screen.getByLabelText('البيان *')).toHaveValue('Synthetic item without code');
  expect(await fieldDb.catalog.count()).toBe(0);
  fireEvent.submit(form);
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(await fieldDb.catalog.count()).toBe(1);
});

it('does not deduplicate intentional same-name items in distinct form instances', async () => {
  const first = openForm();
  fireEvent.submit(first.form);
  await waitFor(() => expect(first.onSaved).toHaveBeenCalledTimes(1));
  cleanup();
  const second = openForm();
  fireEvent.submit(second.form);
  await waitFor(() => expect(second.onSaved).toHaveBeenCalledTimes(1));
  expect(await fieldDb.catalog.count()).toBe(2);
});
