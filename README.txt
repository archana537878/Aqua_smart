AquaSmart - Rooftop Rainwater Harvesting Planner

HOW TO RUN
1. Download and unzip AquaSmart-website.zip.
2. Open the aquasmart_website folder.
3. Double-click index.html. It should open in your web browser.
4. Edit roof area, runoff coefficient, household size, daily use and monthly rainfall.
5. Click "Calculate my results".

FILES
- index.html: page content and layout
- style.css: colours, spacing and responsive design
- script.js: calculations, simulation and charts

NOTES
- The default rainfall values are illustrative sample values, not live Bengaluru data.
- Collection in litres = rainfall in mm x roof area in m² x runoff coefficient.
- The tank simulation begins with an empty tank and adds monthly collection before supplying that month's demand.
- The suggested size is the smallest tested tank that meets at least 90% of estimated annual demand, if any tested size can.
- This is an academic planning estimate, not a professional tank design.
- Google Fonts are loaded from the internet; the site still works without them using fallback fonts.

SAVE AND SHARE PLANS WITH SUPABASE
1. Create a Supabase project at https://supabase.com/.
2. In the Supabase SQL Editor, run the contents of database.sql.
3. In Project Settings > API, copy the Project URL and the legacy anon/public key.
4. Put those two values in supabase-config.js. Do not put a service_role key in this website.
5. Host this folder on an HTTPS static website host. Open the hosted page, calculate a plan, name it and select "Save plan".
6. Share the generated link. Anyone who has the link can view that saved plan; links are not password-protected.

The database only exposes two restricted functions: create a plan and retrieve a plan by its unguessable share ID. Direct table access is disabled. The website does not save names, email addresses or accounts. Public anonymous saving can be abused if widely exposed; add rate limiting or CAPTCHA before using this for a high-traffic public service.
