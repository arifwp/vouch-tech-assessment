# Night-shift handover design

The morning manager should be able to pick a handover date, find the first action to take, and open its original evidence from the same page.

## Theme

Use Tailwind CSS v4 and the existing shadcn/ui New York configuration with Radix, Zinc neutrals, and Lucide icons. Use Manrope through the existing `font-sans` token and retain the shared radius. The assessment uses a light theme.

During UI implementation, set these values in the existing `:root` block in [`src/styles.css`](src/styles.css). The existing `@theme inline` block already maps them to Tailwind utilities.

```css
:root {
  --primary: #047857;
  --primary-foreground: #ffffff;
  --ring: var(--primary);
}
```

Use `bg-primary` and `text-primary-foreground` for the primary button. White text on the solid primary color has a contrast ratio of 5.48:1. Use `background` and `foreground` for the page, `card` for item surfaces, `muted` for evidence panels, and `destructive` for request errors. Use written labels for priority and status. Keep palette values in the theme and use built-in shadcn variants for components. [shadcn theming](https://ui.shadcn.com/docs/theming) · [Tailwind theme variables](https://tailwindcss.com/docs/theme)

## Page and components

Use a single reading column on mobile and desktop. Stack the date field and button on small screens and place them side by side when space allows. Use Tailwind `gap-*` and the standard padding scale.

| Area            | Design                                                                                                                                                                                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Header and date | Show **Night-shift handover**, the hotel name, and the report's 07:00 local cutoff. Pair a labeled `Field` and native date `Input` with a primary **Load handover** `Button`.                                                                                                              |
| Results         | Show **Act first**, **Pending**, and **FYI** in that order. Use `Card` for each item and a neutral `Badge` for its lifecycle state, such as **Still open** or **Newly resolved**. Put the action or finding above its supporting detail.                                                   |
| Evidence        | Use an inline `Collapsible` with a **View sources** button. Show each referenced original event description or verbatim log excerpt with its source ID. Render evidence as escaped React text, preserving line breaks and wrapping long lines.                                             |
| Feedback        | Use `Skeleton` with a readable loading status. Show data warnings in an `Alert` above results. Show a failed request in a destructive `Alert` with a **Retry** button that repeats the failed date. Use `Empty` for a successful response with no items and keep any feed warning visible. |

Add only the needed components from the official shadcn registry. The scaffold is configured and its component directory is currently empty. Defer a custom calendar, extra navigation, charts, and theme controls.

## Build order and acceptance

Use this document for the first implementation checkpoint. Build and verify `POST /handover` next, then apply the theme tokens and assemble the browser view around the same endpoint.

- Switch between May 29 and May 30. The date on the report matches the returned result, including after a failed request and retry.
- Navigate by keyboard to the date field, submit button, and source disclosure. Focus stays visible.
- Check at 360 px and desktop widths. Cards and original-language excerpts wrap within the viewport.
- Open evidence containing HTML characters and verify they display literally. Confirm a feed warning stays visible when the response has zero items.
