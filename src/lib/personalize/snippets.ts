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

/** AMPscript (Salesforce Marketing Cloud) patterns. All of these run in Sendable's preview against your test data. */
export const AMPSCRIPT_SNIPPETS: Snippet[] = [
  {
    id: "amp-greeting", title: "Greeting with a fallback",
    description: "Proper-case the first name, or use a neutral word when it's empty.",
    code: `%%[
VAR @first
SET @first = AttributeValue("FirstName")
IF Empty(@first) THEN SET @first = "there" ENDIF
]%%
<p>Hi %%=ProperCase(@first)=%%,</p>`,
  },
  {
    id: "amp-tier", title: "Content by tier",
    description: "Different copy for each loyalty tier.",
    code: `%%[ IF Tier == "Gold" THEN ]%%
<p>Your Gold perks are waiting.</p>
%%[ ELSEIF Tier == "Silver" THEN ]%%
<p>You're 500 points from Gold.</p>
%%[ ELSE ]%%
<p>Join our rewards programme.</p>
%%[ ENDIF ]%%`,
  },
  {
    id: "amp-lookup", title: "Lookup a value from another table",
    description: "Reads one field from a second test data table (a data extension in Marketing Cloud).",
    code: `%%[ SET @discount = Lookup("Tiers", "Discount", "Tier", AttributeValue("Tier")) ]%%
<p>Your discount: %%=v(@discount)=%%</p>`,
  },
  {
    id: "amp-rows", title: "List recent orders",
    description: "Loop over matching rows, newest first.",
    code: `%%[
SET @rows = LookupOrderedRows("Orders", 3, "OrderDate desc", "SubscriberKey", _subscriberkey)
FOR @i = 1 TO RowCount(@rows) DO
  SET @row = Row(@rows, @i)
]%%
<li>%%=Field(@row, "Item")=%% – %%=FormatNumber(Field(@row, "Price"), "C2")=%%</li>
%%[ NEXT @i ]%%`,
  },
  {
    id: "amp-date", title: "Formatted dates",
    description: "Show a date in a friendly format, or a date 7 days from now.",
    code: `<p>Member since %%=FormatDate(JoinDate, "MMMM yyyy")=%%</p>
<p>Offer ends %%=Format(DateAdd(Now(), 7, "D"), "d MMMM")=%%</p>`,
  },
];
