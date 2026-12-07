# Mobile UI

## Direction

JobLens should feel practical, clear, and dependable for project work in the field. Use a light canvas, strong text hierarchy, simple surfaces, and restrained orange accents. The foundation uses native system fonts.

Shared tokens in `src/theme/tokens.ts` are the source of truth for visual values, and they match the variables in the JobLens UI Systems Figma file. Brand orange is `#FF6A21`, primary text is `#111827`, and secondary text is `#56698A`. Use white and pale slate (`#F0F4F8`) surfaces. Avoid gradients, decorative dashboards, or a separate style for each feature.

## Hierarchy and layout

| Element              | Treatment                                                            |
| -------------------- | -------------------------------------------------------------------- |
| Screen title         | The strongest text on the screen; name the place or task clearly     |
| Section heading      | Smaller than the screen title and stronger than surrounding content  |
| Project or item name | Easy to scan before its metadata                                     |
| Body text            | Comfortable size and line height; concise, plain wording             |
| Supporting details   | Quieter color without making necessary information difficult to read |
| Primary action       | One clear emphasis for the current task                              |

Use spacing to group related information before adding more borders or cards. Let content grow with larger text. Respect safe areas and keyboard space. Use generous touch targets and labels that explain an action.

Orange is an accent, not a default text color. Use dark text on orange controls where needed for contrast; do not assume small white text is readable on brand orange. Communicate status with words or icons as well as color.

The current type scale is 24/30 bold for screen titles, 20/28 semibold for headings, 16/24 for body text, 14/20 semibold for labels, 13/20 for metadata, 16/24 semibold for bar titles, and 12/18 for bar subtitles and tab labels. These are native logical units; keep system font scaling enabled. Use 20-point phone gutters, 16–24-point content spacing, 8-point corner radii, and a minimum 48-point control target. See `src/theme/tokens.ts` for the implemented values.

## App shell

Every screen is built on `AppShell` (`src/components/shell/`). It has three slots: a top bar, the content, and a bottom bar. Each page decides what goes in the two bar slots, so the bars change or disappear from page to page. An empty slot hides that bar and the content takes its space.

| Page kind                     | Top bar                                                                  | Bottom bar                         |
| ----------------------------- | ------------------------------------------------------------------------ | ---------------------------------- |
| Main tab (Home, Projects…)    | `MainTopBar`: JobLens mark, optional actions                             | `MainTabBar`                       |
| Page opened from another page | `PageTopBar`: back button, centred title and subtitle, up to two actions | None, or a bar built for that page |
| Full-screen task (camera)     | None                                                                     | None                               |
| Signed out                    | None                                                                     | None                               |

- Main tabs get their bars from `MainTabShell` in the route file. Any other page renders `AppShell` itself and passes its own bars.
- Build a new bar from the parts, not from scratch: `TopBar` has `left`, `center`, `right` and `below` slots; `BottomBar` takes `BottomBarItem`s or any other controls.
- The bottom bar has no divider line and no orange on its tabs. The current tab is shown by a heavier, darker icon and darker, bolder text.
- The camera is the only orange in a bottom bar: `BottomBarAction`, a raised round button between the tabs (the shared `ActionButton`, which the camera screen also uses to take the photo). It is the one round button in the app. It appears only in project and collection bars, where a photo has somewhere to go. The main tab bar never has it.
- Top bar buttons are bare 24-point icons with a 48-point touch area. They have no background shape; a soft grey rounded square shows only while pressed.
- The centred title is one line and shortens with an ellipsis. Put longer context in the page content.
- The bars own the safe areas at their edge. Screens inside the shell do not add status bar or home indicator padding.
- The navigators draw no headers or tab bars. The system back gesture and the Android back button behave like the back button.

## Navigation

The bottom bar says where you are. The top bar says what this page is: back, the title, and one or two actions for that page.

There are two levels, and each has one bottom bar. The bar changes only when you move between levels.

- **App level:** Home, Projects and Account.
  - **Home:** recent updates from permitted projects, then recent projects. It is not a business metrics dashboard.
  - **Projects:** find and open permitted projects; project workflows belong within that context.
  - **Account:** identity and access support, the last main tab. Keep billing, team administration, and organization configuration in the desktop app.
- **Project level:** Media, Collections, the camera button, Checklists and More (`ProjectTabBar`). Every section is built on `ProjectShell`: a back button that leaves the project, then the project's name with the section under it, left-aligned so long names have room (`PageTopBar` `titleAlign="start"`), the chat button and the bell on the right, and the project bar below. The top bar is the same on every section; a section's own action sits in the page (Upload next to All media on Media, New collection at the top of Collections), except Checklists, whose New checklist is a + before chat (`ProjectShell` `action`; no floating buttons). A project opens on Media: its collections in a row, then a grid of its photos with the ones still on this phone first; a photo opens full screen over both bars. Selecting photos swaps the top bar for "N selected" and the project bar for one Add to collection button (`ProjectShell` `topBar` and `bottomBar`). One collection opens as a page with a back button. Checklists list each checklist as a card; one opens as its own page with its items, where the circle ticks an item, a swipe right marks it done and left not applicable, and the row opens the item as a tall sheet. Anything not yet on JobLens shows a small clock badge, never a sentence. The builder for checklists and templates is a full-screen page with a Modal top bar (close, title, Save: `ModalTopBar`). Chat opens full screen over the project from the chat button (`ProjectShell` `pushed`: no project bar, and back returns to the section), so the chat box sits on the keyboard or home bar; the button has an orange dot for unread messages and is hidden on plans without chat. More holds the counts, the project's details, Edit details and Close project; Requests shows a count without a link until the app can open them.
- **Full-screen tasks** (camera, photo viewer) hide both bars.

Things that belong to the whole app stay in the same place at both levels. The notification bell sits at the top right of the main tabs and every project section ([004](features/004-notifications.md)); chat belongs to one project, so its button sits next to the bell in each project section's top bar (Braden, Nov 29).

Projects are listed as `ProjectCard`s, in the style of the web app's phone-width project card: preview square, name with an Open or Closed tag, address, and when it last changed. The preview square shows the project's newest photo (the web card's rule) and the meta line its photo count; offline or when the photo's address has expired it falls back to the placeholder icon.

The offline bar (`ConnectionBar`, Figma "App/Connection bar") sits under the top bar of every page and opens Photo uploads. Short confirmations use one toast (`useToast`, Figma "App/Toast"), never a dialog.

Uploading is a status, not a place, so it has no tab. `UploadNotice` shows how many photos are still on the phone, on Home when any are waiting and always on Account, and opens the Photo uploads page.

Keep navigation visible and predictable. Do not add a top-level tab for every planned project feature. The project detail structure can grow when those workflows are implemented.

## States and interactions

Every screen that loads content has a skeleton loading state, built from `Skeleton` and `SkeletonRows` (`src/components/skeleton.tsx`). The bars are real from the first moment; only the content is replaced by grey shapes laid out like what is coming, at the same sizes, so nothing jumps. Show skeletons on the first load only. Once content is saved on the phone, show that while it refreshes. Do not use a full-screen spinner.

The foundation is unconnected. Explain that limitation plainly, without presenting fabricated projects or an empty state that implies a successful server response. Do not place active-looking controls on screens when they have no meaningful action.

Connected features should distinguish loading, a confirmed empty result, a failed request, and missing permission. Preserve useful context after errors and provide recovery when it exists. Confirm consequential actions through the interaction appropriate to that action; do not add confirmation dialogs to routine navigation.

The keyboard never covers what you are typing. This is handled once, with `react-native-keyboard-controller` (the library Expo's keyboard guide recommends): `KeyboardProvider` wraps the app, `AppShell` scrolls the focused field above the keyboard on every page and shows the keyboard toolbar (`KeyboardToolbar`: Previous, Next, Done) over it. Never handle the keyboard on a single screen; put a form in `AppShell` or a sheet.

Text fields are `TextField` (Figma "App/Input"): label, an optional "(optional)" note, the input, and its error in red under it. Forms check fields when you leave one and again on submit; a submit with a problem shows the message under that field and moves the cursor there. When a screen needs a toggle, picker, slider, menu or date or time choice, use the phone's own control from `@expo/ui` (installed, not used by any screen yet), so it looks and behaves like the rest of iOS and Android.

Sheets are native form sheets: a route with the `sheetOptions` in `src/app/_layout.tsx` (`presentation: 'formSheet'`) and `SheetContent` inside. iOS and Android animate them, dim the page behind and keep them above the keyboard. Don't build sheets from `Modal`.

Icons are Lucide, the set the web app uses, and are only drawn through `Icon` (`src/components/icon.tsx`). Use the icon the web app uses for the same thing (Media `images`, Collections `folder`, Checklists `clipboard-check`, Chat `messages-square`, edit `pencil`, close and reopen `archive` and `archive-restore`). It holds the list of icons the app uses and the one line weight (`ICON_STROKE`, Lucide's 2 as on the web), kept the same thickness at every size; add an icon to that list before using it, and never import an icon set directly in a screen.

Accessibility labels should describe icon-only controls. Keep reading order sensible and test larger text alongside normal text. Request device permissions when a user begins the relevant capture or library action, with an explanation tied to that task.
