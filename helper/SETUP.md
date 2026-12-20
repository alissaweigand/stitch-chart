# Setting up yarn search

Stitch Chart can look up a yarn you bought by its brand and colour name. For that it needs two free accounts and one small program that you paste in once. It takes about 15 minutes, and none of it asks for a card.

You only do this once. Without it, the app still works: "Add a yarn I bought" uses a photo instead.

## 1. Get a Tavily key (the search)

1. Go to https://app.tavily.com and sign up.
2. On your dashboard, copy your API key. It starts with `tvly-`.

The free plan includes 1,000 searches a month. One yarn lookup uses one. With no card on file, it can't charge you; when a month's searches run out, the app says so and you add yarns by photo until the next month.

Keep the key private. You'll paste it into Cloudflare in step 2, and nowhere else.

## 2. Make the helper on Cloudflare

1. Go to https://dash.cloudflare.com and sign up for a free account.
2. Open **Workers & Pages** and create a new Worker. Start from the plain "Hello World" one.
3. Name it `stitch-chart-yarn` and deploy it.
4. Choose **Edit code**. Delete everything in the editor, then paste in the whole of `helper/yarn-helper.js` from your Stitch Chart repository. Deploy again.
5. Open the Worker's **Settings**, find **Variables and Secrets**, and add a new one:
   - Type: **Secret**
   - Name: `TAVILY_KEY`
   - Value: the key you copied in step 1

   Save, and deploy if Cloudflare asks.
6. Copy the Worker's address. It looks like `https://stitch-chart-yarn.yourname.workers.dev`.

Cloudflare's menus move around from time to time. If a name above doesn't match exactly, look for the closest one.

## 3. Tell Stitch Chart where the helper is

1. Open Stitch Chart and go to the **Yarns** panel.
2. Choose **Yarn search settings**, paste the Worker's address, and press **Test**.
3. "Yarn search is working" means you're done. Do the same on each device you use; the address is saved per device.

## If something goes wrong

- **"Yarn search isn't set up on this device"**: step 3 hasn't been done on this device yet.
- **"Couldn't reach yarn search"**: check the address you pasted. Also check that the Worker's last deploy included the pasted code and the `TAVILY_KEY` secret.
- **"This month's free searches are used up"**: wait for the new month, or add yarns by photo meanwhile.

The helper answers only your Stitch Chart site at `https://alissaweigand.github.io`, so other websites can't use your searches. If you ever move the site, change the address in the `ALLOWED_ORIGINS` line at the top of `yarn-helper.js` and paste it into Cloudflare again.
