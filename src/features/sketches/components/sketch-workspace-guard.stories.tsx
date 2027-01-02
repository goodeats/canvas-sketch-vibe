import type { SketchListItem } from '@shared/sketch';
import type { StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import {
  createMemoryRouter,
  Link,
  RouterProvider,
  redirect,
  useLoaderData,
  useNavigate
} from 'react-router-dom';
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test';
import { StoryDataRouter } from '@/features/rolls/stories/story-data-router';
import { readIntent } from '@/lib/intent-form';
import { buildPreviewSketch, createEmptyDraft } from '../model/sketch-draft';
import { SketchWorkspace } from './sketch-workspace';

function Page() {
  const selectedSketch = useLoaderData<SketchListItem>();
  const navigate = useNavigate();
  return (
    <>
      <Link to="/away">Leave</Link>
      <Link to="/new">Start fresh</Link>
      <button type="button" onClick={() => navigate(-1)}>
        Back
      </button>
      <SketchWorkspace
        mode="edit"
        selectedSketch={selectedSketch}
        sketches={[selectedSketch]}
        staging={false}
      />
    </>
  );
}
function Fixture() {
  const [router] = useState(() => {
    let sketch: SketchListItem = {
      ...buildPreviewSketch(createEmptyDraft(), null),
      category: 'user',
      editorMode: 'script',
      script: 'original'
    };
    return createMemoryRouter(
      [
        {
          id: 'root',
          path: '/',
          loader: () => ({ sidebarOpen: true, panelRightOpen: true }),
          HydrateFallback: () => null,
          children: [
            { path: 'away', element: <p>Destination</p> },
            {
              path: 'new',
              element: <SketchWorkspace mode="new" sketches={[]} staging={false} />,
              action: () => redirect('/sketches/preview')
            },
            {
              path: 'sketches/preview',
              Component: Page,
              loader: () => ({ ...sketch }),
              action: async ({ request }) => {
                const { script } = (await readIntent(request)).payload as SketchListItem;
                if (script === 'fail') return { ok: false, message: 'Save failed' };
                if (script === 'pending')
                  await new Promise<void>((resolve) =>
                    window.addEventListener('finish-save', () => resolve(), { once: true })
                  );
                sketch = { ...sketch, script: script.toLowerCase() };
                return { ok: true };
              }
            }
          ]
        }
      ],
      { initialEntries: ['/away', '/sketches/preview'] }
    );
  });
  return <RouterProvider router={router} />;
}
export default { title: 'Sketches/Navigation guard', component: Fixture };
export const Saves: StoryObj<typeof Fixture> = {
  play: async ({ canvasElement }) => {
    const ui = within(canvasElement);
    const input = await ui.findByDisplayValue('original');
    for (const script of ['first', 'SECOND']) {
      fireEvent.change(input, { target: { value: script } });
      await userEvent.click(await ui.findByRole('button', { name: 'Save' }));
      await ui.findAllByText('Saved');
      await waitFor(() => expect(input).toHaveValue(script.toLowerCase()));
      await waitFor(() => expect(warns()).toBe(false));
    }
  }
};

function warns() {
  return !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
}
export const Navigation: StoryObj<typeof Fixture> = {
  play: async ({ canvasElement }) => {
    const ui = within(canvasElement);
    const body = within(document.body);
    const input = await ui.findByDisplayValue('original');
    await waitFor(() => expect(warns()).toBe(false));
    fireEvent.change(input, { target: { value: 'edited' } });
    await waitFor(() => expect(warns()).toBe(true));
    await userEvent.click(ui.getByText('Leave'));
    const dialog = within(await body.findByRole('alertdialog'));
    const keep = dialog.getByText('Keep editing');
    await waitFor(() => expect(keep).toHaveFocus());
    await userEvent.click(keep);
    await waitFor(() => expect(ui.getByText('Leave')).toHaveFocus());
    await expect(input).toHaveValue('edited');
    await userEvent.click(ui.getByText('Back'));
    await userEvent.click(await body.findByText('Discard changes'));
    await ui.findByText('Destination');
    await waitFor(() => expect(warns()).toBe(false));
  }
};
export const SaveDuringEditing: StoryObj<typeof Fixture> = {
  play: async ({ canvasElement }) => {
    const ui = within(canvasElement);
    const input = await ui.findByDisplayValue('original');
    fireEvent.change(input, { target: { value: 'fail' } });
    await userEvent.click(await ui.findByRole('button', { name: 'Save' }));
    await ui.findByText('Save failed');
    await expect(input).toHaveValue('fail');
    await waitFor(() => expect(warns()).toBe(true));
    fireEvent.change(input, { target: { value: 'pending' } });
    await userEvent.click(await ui.findByRole('button', { name: 'Save' }));
    await ui.findAllByText('Saving…');
    fireEvent.change(input, { target: { value: 'later' } });
    window.dispatchEvent(new Event('finish-save'));
    await ui.findAllByText('Unsaved changes');
    const live = await ui.findByDisplayValue('later');
    await waitFor(() => expect(warns()).toBe(true));
    fireEvent.change(live, { target: { value: 'pending' } });
    // Re-query after the edit: a stale node can keep the pre-reconcile value when the
    // parent re-renders mid-change (isSaving / location key), which is the CI flake.
    await ui.findByDisplayValue('pending');
    await ui.findAllByText('Saved');
    await waitFor(() => expect(warns()).toBe(false));
    await userEvent.click(ui.getByText('Leave'));
    await ui.findByText('Destination');
  }
};
export const Create: StoryObj<typeof Fixture> = {
  play: async ({ canvasElement }) => {
    const ui = within(canvasElement);
    await userEvent.click(await ui.findByText('Start fresh'));
    const add = await ui.findByText('Add layer');
    await waitFor(() => expect(warns()).toBe(false));
    await userEvent.click(add);
    await waitFor(() => expect(warns()).toBe(true));
    await userEvent.click(await ui.findByRole('button', { name: 'Create' }));
    await ui.findByDisplayValue('original');
    await waitFor(() => expect(warns()).toBe(false));
  }
};

export const LoadingSavedSketch: StoryObj<typeof Fixture> = {
  render: () => (
    <StoryDataRouter>
      <div className="relative h-80">
        <SketchWorkspace mode="edit" sketches={[]} staging={false} />
      </div>
    </StoryDataRouter>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('status')).toHaveTextContent('Loading sketch');
    await expect(canvas.queryByRole('textbox')).toBeNull();
    await expect(canvas.queryByRole('button', { name: /save/i })).toBeNull();
  }
};
