# @workflow/ui

Shared React 19 components adapted from the [shadcn/ui New York registry](https://ui.shadcn.com/) under the [MIT license](LICENSE.shadcn.md). The package owns presentation and interactions. Keep workflow data, API calls and editor state in the application.

## Using the kit

The web app loads [the shared stylesheet](src/styles.css) once through [globals.css](../../apps/web/app/globals.css). Tailwind 4 runs through PostCSS. The stylesheet scans this package, and the application adds its own source directories. Add a source directive when introducing a new directory of application components.

```tsx
import { Button, Field, Input, Label } from "@workflow/ui";

export function WorkflowName() {
  return (
    <Field>
      <Label htmlFor="workflow-name">Workflow name</Label>
      <Input id="workflow-name" name="name" required />
      <Button type="submit">Save workflow</Button>
    </Field>
  );
}
```

Individual imports such as `@workflow/ui/components/button` also work. Use a client component for event handlers, state, hooks and calls to `toast`. Mount one `Toaster` in the consuming app to display notifications. Supply accessible names for icon-only controls and include a title in each dialog. The sidebar supports controlled state and leaves persistence to the application.

## Component inventory

Open `/design-system` in the web app to search the examples, filter by category, change the theme or copy an import. When adding a component, register its example in [examples.tsx](../../apps/web/features/design-system/examples.tsx). The [coverage test](../../apps/web/tests/design-system.test.mjs) checks the catalog against the component files.

| Purpose               | Modules                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| Actions and selection | Button, button group, toggle, toggle group, checkbox, radio group, switch, slider                       |
| Forms                 | Field, label, input, input group, input OTP, textarea, select, native select, calendar                  |
| Navigation            | Breadcrumb, command, context menu, dropdown menu, menubar, navigation menu, pagination, sidebar, tabs   |
| Overlays              | Dialog, alert dialog, drawer, sheet, popover, hover card, tooltip                                       |
| Layout and content    | Accordion, aspect ratio, avatar, card, collapsible, item, kbd, resizable, scroll area, separator, table |
| Feedback              | Alert, badge, empty, progress, skeleton, spinner, Sonner                                                |

The [entry point](src/index.ts) also exposes the existing StatusBadge, useIsMobile, cn and toast. Compose Command with Popover for a searchable picker. Compose Calendar with Popover for date selection.

## Workspace patterns

- Use WorkflowMark for the product symbol and PageHeader for a screen title, optional description and actions. Pass `actionsClassName` to adjust wrapping for narrow layouts. ActionToolbar groups controls in a fieldset. Give filter groups an accessible label.
- SearchField takes a required `label` and forwards input props and refs. Its className sizes the wrapper. Keep query state and filtering in the feature.
- Use Table for tabular data. Pair numbered PageControls with a one-based page, positive pageSize and total. Reset the page when filters change and clamp it when data shrinks. For cursor feeds pass loaded, moreLabel and onMore. The feature retains fetched rows and hides the control when there is no next page.
- Use ResourceState for empty, loading and error feedback. Pass recovery controls as children, outside the live region. Use the inline StatusBadge variant in compact run inspectors.

Match the Workflow collections underline across horizontal tab lists. Use `CollectionButton` with a shared, per-list indicator ID for filters that update one collection. The segmented format switcher in the builder’s **workflow output** is the sole exception. Pass `segmented` to that `DataViewer` instance only. Input and individual node viewers use the default underline.

Use `<Tabs animated>` with a `defaultValue` or controlled `value` for horizontal tabs that need a moving selection indicator and panel fade. Each group has its own Motion layout ID. Use the standard trigger for this indicator. Slotted triggers retain their own visuals. Reduced motion keeps the static Radix selection.

## Theming and maintenance

The kit maps Material 3 surface and content roles to two palettes in [styles.css](src/styles.css). Lexisync Light and Lexisync Dark follow the [Lexisync GraphQL client](https://graphql.lexisync.work/). Both use neutral zinc surfaces and controls, purple for active execution, green for success, amber for waiting and red for failure. Input outlines and light syntax colors are adjusted for contrast. Use the semantic success, warning and destructive colors for state feedback. Set `.dark` on the document root for dark mode, including portalled content. Override semantic tokens in the application or pass a className for a single instance. The web app imports Tailwind Preflight before the kit. The kit limits its own base resets to component slots.

The interface uses Arial with sans-serif fallbacks. Code and structured data use locally bundled Fira Code. The type scale uses 12px for metadata, 14px for controls and 24–30px for page titles. Use a 4px spacing grid, 8px action gaps, 24px section spacing, 36px standard controls and 16px control icons. Use the control, menu and dialog shadows for their respective surfaces. Add custom Tailwind scale names to [the merge configuration](src/lib/utils.ts) so consumers can override defaults.

Use the Foundations panel in the showcase to switch token views and copy CSS variables. [Contrast tests](tests/foundations.test.mjs) check core text pairs at 4.5:1 and input boundaries at 3:1 against the solid surfaces. Check translucent states, focus, reduced motion and portalled overlays in the browser when changing themes.

Use [components.json](components.json) for registry settings and package import aliases. Review registry updates for local accessibility, theme and server-rendering changes. Re-export new modules in the entry point. Verify with `bun run --cwd packages/ui test`, `bun run --cwd packages/ui typecheck`, `bun run check:boundaries`, `bun run lint` and `bun run --cwd apps/web build`.
