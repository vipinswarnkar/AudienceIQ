# Interview notes

Short answers to questions this project tends to raise.

**What does it do, in one line?**
It reads public comments on a YouTube channel and its competitors, finds what
viewers feel and care about, and turns that into labeled video ideas and briefs.

**What was the hardest problem?**
Keeping the AI honest. Early versions let the model say "your audience wants X"
with no evidence. Now code decides the evidence label from the comments, and the
model only writes the creative parts. If a comment did not ask for a video, the
idea cannot be labeled as audience demand.

**Why not send every comment to the model?**
Cost and reproducibility. Rules label every comment for free, clustering groups
them using embeddings that already exist, and the model sees at most 5 comments
per theme in batches. Cost stays roughly flat whether there are 300 or 3,000 comments.

**How do you know the labels are any good?**
A 60-comment hand-labeled set in English, Hinglish and Hindi. Emotions macro-F1
0.83, intents 0.76. Precision is high, recall is weaker; sarcasm is the main
failure. A CI test fails if a change drops quality below a floor.

**What happens when the model is down or rate-limited?**
Bounded retries, then the configured fallback models, then labeled template
output. Collected YouTube data is checkpointed first, so only the AI stages
need a retry. Demo data is never silently swapped in.

**How did you make it faster?**
Parallel comment collection with a worker limit, a YouTube response cache,
loading the embedding model while data downloads, and reusing stored
embeddings. A simulated run went from 20 s to 3.2 s with 8 workers.

**What would you do next?**
Run it on real channels and compare the recommendation approaches with human
ratings, add an AI-checked label pass for sarcasm, and move jobs to a durable queue.

**What did you deliberately not build?**
View predictions, virality scores, demographics and claims about watching
videos. The data to support them is not available from public comments.
