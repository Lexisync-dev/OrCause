# Frontend ownership and refactoring checks

## Current structure after Phase 47

All eleven URLs and their query parameters remain stable. Start in [web](../apps/web) and follow the ownership table when making changes.

| Location                                                       | Responsibility                                                                                                                                                                                |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [app](../apps/web/app)                                         | Next.js route entry points, metadata, root layout and global CSS                                                                                                                              |
| [features](../apps/web/features)                               | Screen composition, domain interactions and local styles                                                                                                                                      |
| [workflow-builder](../apps/web/features/workflow-builder)      | Builder initialization and editor layout, canvas, node forms, inspector, debugger, validation and execution panel                                                                             |
| [builder stores](../apps/web/features/workflow-builder/stores) | Zustand editor state, history, preview actions and palette preferences. Keep shared preferences in lib/stores.                                                                                |
| [lib/query](../apps/web/lib/query)                             | React Query keys, resources, hooks, result handling and cache configuration. Keep remote records out of editor history.                                                                       |
| [lib/api](../apps/web/lib/api)                                 | Server actions grouped by resource. Import actions or credentials from screens. Only client.ts owns Axios and request authorization.                                                          |
| [components](../apps/web/components)                           | Workspace layout, providers and shared web components                                                                                                                                         |
| [UI](../packages/ui/src)                                       | Shared primitives including PageHeader and theme tokens                                                                                                                                       |
| [node forms](../packages/node-forms/src)                       | Conditional property rendering, mode switches, typed controls and editor slots. The builder supplies credential, expression, header and collection integrations.                              |
| [data viewer](../packages/data-viewer/src)                     | DataViewer, JsonBlock and field inspection for caller-supplied data                                                                                                                           |
| [data mapping](../packages/data-mapping/README.md)             | Typed mappings, inference and transformations. [MappingField](../apps/web/features/workflow-builder/inspector/MappingField.tsx) owns source selection and updates one configuration on Apply. |
| [expression editor](../packages/expression-editor/src)         | Controlled editing, lazy CodeMirror studio, field insertion, diagnostics, snippets, sample comparison and previews. The web adapter supplies graph references, fixtures and run snapshots.    |

Keep reusable packages browser-safe and independent of the app. Register new package sources for Tailwind scanning and Next.js transpilation where needed. Web libraries cannot import components. Neither libraries nor shared components may depend on features. Only the route layer may import route modules. Run `bun run check:boundaries` to exercise [the import rules](../scripts/web-boundaries.mjs) and workspace checks.

## Authoring components

- [Builder](../apps/web/features/workflow-builder/Builder.tsx) scopes Motion for React to the workflow editor. Use `motion/react` for interactive transitions. The execution tabs and run list each have a local selection indicator so scrolling and resizing stay independent. Respect the system setting through `MotionConfig` and use `useReducedMotion` for effects such as the [publish preview](../apps/web/features/workflow-builder/toolbar/WorkflowPreview.tsx) drawing its connections. React Flow owns canvas positioning and gestures.
- Use [UI primitives](../packages/ui/src/components/ui) for controls. Declare conditional fields, controls and help in the browser-safe catalog. Pass application callbacks through [NodeParameters](../apps/web/features/workflow-builder/inspector/NodeParameters.tsx). Keep composite editors such as Join and HTTP settings local to the builder.
- Register each operation's SVG and paired light and dark colors in [NodeGlyph](../apps/web/features/workflow-builder/nodes/NodeGlyph.tsx). Give it a distinct silhouette so it remains recognizable at small sizes and in grayscale. Keep execution and routing colors separate. Center the glyph on the icon face and attach handles to that face. Include the caption below it in the measured frame for layout and snapping. Check dynamic port height and overview scale before changing [node geometry](../apps/web/features/workflow-builder/nodes/node-design.ts).
- Keep connection operations atomic in the [builder store](../apps/web/features/workflow-builder/stores/builder-store.ts). Validate replacement wires against a graph excluding the old edge. Preserve its index for ordered merges. A loose connection can create a node at either end and one undo removes both changes.
- A test bypass runs a temporary, validated graph. Never send it to save, publish, debug, replay or worker execution. Its output does not replace the expression editor's full-graph sample.

- [Parameter tools](../apps/web/features/workflow-builder/inspector/ParameterTools.tsx) index rendered control labels. Keep labels associated with their inputs. The saved node baseline follows acknowledged snapshots, including when autosave completes after newer edits.
- [Connection choices](../apps/web/features/workflow-builder/canvas/connections.ts) use contract validation for existing ports. [Routing](../apps/web/features/workflow-builder/canvas/edge-routing.ts) checks for a clear horizontal lane on forward wires and falls back to the selected spline or right-angle style. Edge labels show counts and types. Open the inspector on a selected wire for the actual source output.
- [Replacement](../apps/web/features/workflow-builder/canvas/replace-node.ts) keeps node IDs, positions, custom labels and ports matching by ID. A narrower input retains the first matching edge. Always disclose the removal count before applying. Resetting the transient preview prevents old pins from being used for the new operation.

## Baseline at efce6b1

The web workspace has eleven page routes. Seven client pages contain screen logic, while four server pages compose features or read route parameters. The builder route alone contains 113 files and 15,180 lines of TypeScript and TSX. The rest of the route tree imports builder actions in 16 places and builder query keys in ten. The global command menu also imports both. Of 63 test files, 61 reference app or builder paths.

| Coupling                                                         | Risk when moving code                               | Target owner                                                                                                                           |
| ---------------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Next pages, screens, CSS and data access in app                  | Broken URLs, server boundaries or missing utilities | Keep routes, metadata and route loading in app. Move screens to features and explicitly scan them for Tailwind.                        |
| Builder actions used by unrelated screens                        | A server import can enter a client bundle           | Keep server actions behind use server entry points in lib/api. Keep authorization inside the server client.                            |
| Store, undo history, previews and query cache                    | State leakage across workflow changes               | Keep the editor store scoped to its provider. Preserve query key tuples, invalidations and zero cache lifetimes for sensitive details. |
| Canvas, validation, execution and node settings in one directory | UI changes reach the graph serializer or runtime    | Group by capability. Preserve draft compatibility and graph validation.                                                                |
| Viewer, expression studio and CSS bound to builder files         | Reuse imports application behavior                  | Extract browser-safe packages with public entry points. Keep app state and network orchestration in web.                               |
| Workspace chrome, common controls and theme CSS                  | Diverging styles and duplicate tokens               | Keep navigation in web and tokens and reusable visual primitives in UI.                                                                |

## Verification gates

For each move, update importers including dynamic imports, tests and CSS. Run the affected tests, type checking and boundary checks. Preserve the existing paths, workflow query parameters and server-rendered error handling. Verify package manifests, frozen install, production build and the isolated Chromium suite before handoff.

The interactive checks cover worker stepping, comparison, fixture isolation, field search, navigation, settings persistence, credential replacement and concurrent drafts. Use synthetic data. A structural refactor must not send external requests, activate workflows or change a running deployment.
