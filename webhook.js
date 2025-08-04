import express from 'express';
import Stripe from 'stripe';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2023-10-16',
});

const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE);

const app = express();

import cors from 'cors';

app.use(cors({
  origin: 'https://sumitup.uk' // 👈 replace with your Hostinger frontend domain
}));


app.post('/webhook', async (req, res) => {
  let rawBody = '';
  req.on('data', chunk => {
    rawBody += chunk.toString();
  });

  req.on('end', async () => {
    const sig = req.headers['stripe-signature'];
    let event;

    try {
      event = stripe.webhooks.constructEvent(rawBody, sig, endpointSecret);
      console.log(`🔔 Received event: ${event.type}`);

      if (event.type === 'checkout.session.completed') {
  const session = event.data.object;
  const userId = session.client_reference_id;

  if (!userId) {
    console.error("❌ No Supabase user ID found in session metadata");
    return res.status(400).send("Missing user ID");
  }

  const { error: updateError } = await supabase.auth.admin.updateUserById(userId, {
    user_metadata: { role: "pro" },
  });

  if (updateError) {
    console.error("❌ Failed to update metadata:", updateError.message);
    return res.status(500).send("Metadata update failed.");
  }

  console.log("✅ Metadata updated for user ID:", userId);
}


      res.json({ received: true });
    } catch (err) {
      console.error(`❌ Webhook error: ${err.message}`);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }
  });
});

app.use(express.json());

app.post('/create-checkout-session', async (req, res) => {
  const { userId, email } = req.body;

  if (!userId || !email) {
    return res.status(400).json({ error: 'Missing user ID or email' });
  }

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'gbp',
            product_data: {
              name: 'SumItUp Pro Subscription'
            },
            unit_amount: 14900, // price in cents (e.g. $9.99)
          },
          quantity: 1,
        }
      ],
      customer_email: email,
      client_reference_id: userId, // ✅ used in your webhook to identify the Supabase user
      success_url: `${process.env.BASE_URL}/upgrade-successful.html`,
      cancel_url: `${process.env.BASE_URL}/`,
    });

    res.json({ url: session.url });
  } catch (error) {
    console.error('❌ Stripe session error:', error.message);
    res.status(500).json({ error: 'Could not create Stripe session' });
  }
});


app.listen(3030, () => console.log('✅ Webhook server running on http://localhost:3030/webhook'));