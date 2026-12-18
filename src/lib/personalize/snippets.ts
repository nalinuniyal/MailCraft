export interface Snippet {
  id: string;
  title: string;
  description: string;
  code: string;
}

/** Common personalization patterns in generic merge-tag syntax. Adapt to your sending platform. */
export const PERSONALIZATION_SNIPPETS: Snippet[] = [
  {
    id: "greeting-fallback", title: "Greeting with a fallback",
    description: "Use the subscriber's first name, or a neutral word when it's empty.",
    code: `<p>Hi {{ first_name | default: "there" }},</p>`,
  },
  {
    id: "conditional-liquid", title: "Conditional block (Liquid style)",
    description: "Show different copy depending on a field. Works on platforms that use Liquid.",
    code: `{% if country == "UK" %}
<p>Free UK delivery on orders over £50.</p>
{% else %}
<p>Free shipping on orders over $60.</p>
{% endif %}`,
  },
  {
    id: "conditional-handlebars", title: "Conditional block (Handlebars style)",
    description: "The same idea for platforms that use Handlebars.",
    code: `{{#if loyalty_tier}}
<p>You're a {{ loyalty_tier }} member.</p>
{{else}}
<p>Join our rewards programme.</p>
{{/if}}`,
  },
  {
    id: "loop-items", title: "Loop over items",
    description: "Render a list, such as cart items or recommendations.",
    code: `{% for item in items %}
<p>{{ item.name }} – {{ item.price }}</p>
{% endfor %}`,
  },
  {
    id: "footer-links", title: "Unsubscribe and preferences links",
    description: "Every marketing email needs a working unsubscribe link.",
    code: `<a href="{{ unsubscribe_url }}">Unsubscribe</a> · <a href="{{ preferences_url }}">Email preferences</a>`,
  },
  {
    id: "pipes", title: "Pipe-style merge tags",
    description: "Some platforms use *|TAG|* instead of braces.",
    code: `<p>Hi *|FNAME|*,</p>`,
  },
];
