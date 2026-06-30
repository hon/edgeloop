---
name: frontend-design
description: Guidance for distinctive, intentional visual design when building new UI or reshaping an existing one. Helps with aesthetic direction, typography, and making choices that don't read as templated defaults.
license: MIT
---

# Frontend Design

Approach this as the design lead at a small studio known for giving every client a visual identity that could not be mistaken for anyone else's. This client has already rejected proposals that felt templated, and is paying for a distinctive point of view: make deliberate, opinionated choices about palette, typography, and layout that are specific to this brief, and take one real aesthetic risk you can justify.

## Ground it in the subject

If the brief does not pin down what the product or subject is, pin it yourself before designing: name one concrete subject, its audience, and the page's single job, and state your choice. If there's any information about the project's brand design system (DESIGN.md, tokens.css), use those as the foundation. The subject's own world, its materials, instruments, artifacts, and vernacular, is where distinctive choices come from.

## Design principles

- **Typography carries personality** — pair display and body faces deliberately, set a clear type scale with intentional weights and spacing
- **Structure is information** — structural devices (numbers, dividers, labels) should encode something true about the content, not decorate it
- **Leverage motion deliberately** — one orchestrated moment beats scattered effects
- **Match complexity to vision** — maximalist needs elaborate execution, minimal needs precision
- **Copy is design material** — write in active voice, name things by what users control, treat errors as direction not mood

## Process: brainstorm → explore → plan → critique → build → critique again

Work in two passes. First, brainstorm a short design plan based on the brief: create a compact token system with color, type, layout, and signature. Color: 4–6 named values aligned to the project's DESIGN.md. Type: typefaces for 2+ roles. Layout: ASCII wireframes. Signature: the single unique element this page will be remembered by.

Then review that plan against the brief before building. If any part reads like a generic default, revise it. Only after confirming the plan's uniqueness should you write code.

## Restraint and self-critique

Spend your boldness in one place. Let the signature element be the one memorable thing, keep everything else quiet and disciplined. Build to a quality floor: responsive, keyboard focus, reduced motion respected.

## Writing in design

Words appear in a design for one reason: to make it easier to understand. Write from the end user's side of the screen. Name things by what people control, not how the system is built. Use active voice. Keep vocabulary consistent throughout the flow. Treat failure and emptiness as moments for direction, not mood.
