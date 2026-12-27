"""Built-in learning content: fallback question bank and word-memory sets.

This content is seeded into the database on first start. It doubles as the
offline fallback when the Gemini API is not configured or unavailable.
"""

from __future__ import annotations

from typing import Any

TOPICS: list[str] = [
    "Memory & Learning",
    "Neuroscience Basics",
    "Attention & Cognitive Load",
    "Study Strategies",
    "Spaced Repetition",
]

MIXED_TOPIC = "Mixed review (your weak areas)"

DIFFICULTIES: tuple[str, ...] = ("easy", "medium", "hard")

WORD_COUNT_BY_DIFFICULTY = {"easy": 5, "medium": 7, "hard": 9}

STUDY_SECONDS_PER_WORD = {"easy": 2.6, "medium": 2.8, "hard": 3.0}


def _q(topic: str, question: str, options: list[str], correct_index: int, explanation: str, difficulty: str) -> dict[str, Any]:
    return {
        "topic": topic,
        "question": question,
        "options": options,
        "correct_index": correct_index,
        "explanation": explanation,
        "difficulty": difficulty,
    }


FALLBACK_QUESTIONS: list[dict[str, Any]] = [
    # ------------------------------------------------------ Memory & Learning
    _q("Memory & Learning", "Which memory store holds a small amount of information for roughly 15–30 seconds without rehearsal?",
       ["Sensory memory", "Short-term memory", "Procedural memory", "Long-term memory"], 1,
       "Short-term memory briefly holds a limited amount of information; without rehearsal or elaboration, it fades within seconds.", "easy"),
    _q("Memory & Learning", "What is the 'testing effect' in learning science?",
       ["Re-reading notes improves test confidence more than recall", "Retrieving information from memory strengthens later retention more than restudying", "Tests only measure what was already learned and do not change memory", "Studying in a noisy room improves focus during tests"], 1,
       "Practice testing (retrieval practice) tends to produce better long-term retention than spending the same time rereading.", "easy"),
    _q("Memory & Learning", "According to Ebbinghaus's forgetting curve, when is forgetting usually fastest?",
       ["Right after learning, then it slows down", "Only after a full week has passed", "Forgetting happens at a constant rate forever", "Forgetting is fastest just before a test"], 0,
       "Ebbinghaus found that most forgetting occurs soon after learning, with the rate slowing over time — which is why early review helps.", "medium"),
    _q("Memory & Learning", "What does 'interleaving' mean as a study technique?",
       ["Studying one topic in long, uninterrupted blocks", "Mixing different types of problems or topics within a study session", "Reviewing material only the night before an exam", "Rewriting notes in alternating colors"], 1,
       "Interleaving mixes related topics or problem types, which can feel harder but often improves discrimination and transfer.", "medium"),
    _q("Memory & Learning", "Which of these is the best example of elaborative rehearsal?",
       ["Repeating a word aloud ten times", "Copying a definition word for word", "Explaining a new concept in your own words and linking it to what you already know", "Highlighting every sentence in a textbook"], 2,
       "Elaboration connects new information to existing knowledge, creating more retrieval cues.", "medium"),
    _q("Memory & Learning", "The 'generation effect' refers to the finding that people tend to…",
       ["remember information better when they produce it themselves rather than simply reading it", "forget information faster when they generate examples", "remember only the first item in a list", "learn better when all answers are provided immediately"], 0,
       "Actively generating an answer or explanation leads to stronger memory than passively receiving the same information.", "hard"),
    _q("Memory & Learning", "Why does cramming often lead to weak long-term retention?",
       ["It uses too much sleep", "It creates familiarity that feels like mastery but involves little spaced retrieval", "It makes information impossible to recognize", "It only works for visual learners"], 1,
       "Massed study can produce a feeling of fluency while providing few opportunities for effortful, spaced retrieval.", "medium"),
    _q("Memory & Learning", "Which statement best describes sleep's role in learning?",
       ["Sleep has no effect on memory once studying ends", "Sleep weakens memories so the brain can make room for new ones", "Sleep supports the consolidation of newly learned memories", "Only REM sleep matters, and only for motor skills"], 2,
       "Sleep is thought to support memory consolidation, helping stabilize and integrate newly learned information.", "easy"),

    # ---------------------------------------------------- Neuroscience Basics
    _q("Neuroscience Basics", "Which brain structure is strongly associated with forming new declarative memories?",
       ["Amygdala", "Hippocampus", "Cerebellum", "Medulla"], 1,
       "The hippocampus is a key structure for encoding and consolidating new declarative (fact and event) memories; it does not store all memories permanently.", "easy"),
    _q("Neuroscience Basics", "What is neuroplasticity?",
       ["The brain's ability to reorganize its connections in response to experience", "The brain's tendency to stay fixed after childhood", "The electrical noise produced by neurons", "The process of neurons dividing to make new brain cells"], 0,
       "Neuroplasticity is the nervous system's capacity to change its structure and function with experience, learning, and recovery — it continues across the lifespan, though it varies by region and age.", "easy"),
    _q("Neuroscience Basics", "Long-term potentiation (LTP) refers to…",
       ["a permanent loss of synapses after injury", "a lasting increase in synaptic strength following repeated activity", "the slowing of nerve signals with age", "the death of unused neurons"], 1,
       "LTP is an activity-dependent strengthening of synaptic connections and is one of the most studied cellular models of learning and memory.", "medium"),
    _q("Neuroscience Basics", "Which neurotransmitter is central to reward-based reinforcement learning?",
       ["Dopamine", "Insulin", "Melatonin", "Histamine"], 0,
       "Dopamine signaling is strongly linked to reward prediction and reinforcement, helping the brain learn from outcomes.", "easy"),
    _q("Neuroscience Basics", "The cerebellum is especially important for…",
       ["language comprehension", "motor coordination and some procedural learning", "long-term factual memory", "regulating body temperature"], 1,
       "The cerebellum fine-tunes movement and contributes to procedural learning, such as practiced motor skills.", "easy"),
    _q("Neuroscience Basics", "The phrase 'neurons that fire together, wire together' summarizes…",
       ["Hebbian plasticity", "the all-or-none law of action potentials", "the fight-or-flight response", "the blood-brain barrier"], 0,
       "Hebb's principle describes how repeated, correlated activation of connected neurons can strengthen their connection.", "medium"),
    _q("Neuroscience Basics", "The prefrontal cortex is most closely involved in…",
       ["breathing and heart rate", "planning, working memory, and cognitive control", "visual processing in the retina", "balance and posture"], 1,
       "The prefrontal cortex supports higher-order functions such as planning, working memory, and inhibiting impulses.", "easy"),
    _q("Neuroscience Basics", "Which statement about adult neuroplasticity is most accurate?",
       ["The adult brain cannot change at all", "Plasticity only occurs during the first year of life", "Plasticity continues throughout life, though its extent varies by region and experience", "Plasticity means the brain is equally changeable at every age"], 2,
       "Plasticity persists across the lifespan, but windows of heightened sensitivity and regional differences mean it is not uniform at all ages.", "hard"),

    # ------------------------------------------------ Attention & Cognitive Load
    _q("Attention & Cognitive Load", "In Baddeley's model of working memory, what does the 'central executive' do?",
       ["Stores visual images permanently", "Directs attention and coordinates information among the buffers", "Produces speech sounds only", "Encodes long-term memories during sleep"], 1,
       "The central executive is the attentional control system that coordinates the phonological loop, visuospatial sketchpad, and episodic buffer.", "medium"),
    _q("Attention & Cognitive Load", "Cognitive load theory distinguishes intrinsic, extraneous, and germane load. What is 'extraneous load'?",
       ["Mental effort caused by how material is presented rather than by the learning itself", "The effort required to understand the core ideas of a topic", "The useful effort of connecting new ideas to prior knowledge", "The total number of hours spent studying"], 0,
       "Extraneous load comes from poor design or distractions and should be reduced so working memory can focus on learning.", "medium"),
    _q("Attention & Cognitive Load", "What is 'inattentional blindness'?",
       ["A complete inability to see in dim light", "Failing to notice a visible stimulus because attention is engaged elsewhere", "Forgetting a fact after a long delay", "Difficulty recognizing familiar faces"], 1,
       "Classic experiments show that people can miss an unexpected object when their attention is absorbed by another task.", "medium"),
    _q("Attention & Cognitive Load", "Why can taking a short break help problem solving?",
       ["Breaks guarantee the correct answer will appear", "Stepping away can reduce fixation on a failed approach and allow further processing", "Breaks erase incorrect memories", "Attention improves only when you stop studying permanently"], 1,
       "Breaks — sometimes called incubation — can help loosen fixation and let less deliberate processing contribute to solutions, though effects vary.", "easy"),
    _q("Attention & Cognitive Load", "What usually happens to reaction time as a task becomes more cognitively demanding?",
       ["It usually gets faster", "It usually gets slower", "It is unaffected by task difficulty", "It becomes exactly the same for everyone"], 1,
       "More demanding decisions typically require more processing time, so responses tend to slow down.", "easy"),
    _q("Attention & Cognitive Load", "Which habit is most likely to increase extraneous cognitive load while studying?",
       ["Studying in a quiet space with materials ready", "Switching between a lecture and social media notifications", "Using worked examples before solving problems yourself", "Spacing practice across several days"], 1,
       "Task-switching and notifications compete for attention and working memory, adding load unrelated to the material itself.", "easy"),
    _q("Attention & Cognitive Load", "Sustained attention is best described as…",
       ["The ability to hold focus on a task over time", "The ability to remember a list forever", "The speed of muscle reflexes", "The tendency to notice every detail in a room"], 0,
       "Sustained attention, or vigilance, is the capacity to keep focus on a task across an extended period.", "medium"),
    _q("Attention & Cognitive Load", "The Posner cueing task is used to study…",
       ["how spatial cues direct visual attention", "how memories are stored during sleep", "how language is produced", "how the cerebellum controls balance"], 0,
       "In Posner's task, a cue makes a response faster at the cued location, revealing covert shifts of attention.", "hard"),

    # --------------------------------------------------------- Study Strategies
    _q("Study Strategies", "Which strategy is the clearest example of active recall?",
       ["Re-reading a chapter twice", "Closing the book and writing down everything you remember", "Listening to a lecture again at a faster speed", "Copying slides into prettier notes"], 1,
       "Active recall requires retrieving information without looking, which strengthens memory more than passive review.", "easy"),
    _q("Study Strategies", "What does 'spaced practice' mean?",
       ["Studying the same material in one long session", "Distributing study sessions over time with gaps between them", "Studying only when you feel motivated", "Reviewing material in random order without gaps"], 1,
       "Spacing spreads practice across time; the gaps make each retrieval a bit effortful, which supports long-term retention.", "easy"),
    _q("Study Strategies", "What is the best use of practice tests?",
       ["To get a grade and stop thinking about the topic", "To discover gaps and practice retrieval, then review the feedback", "To prove that re-reading was enough", "Only to be used the night before an exam"], 1,
       "Practice tests are most useful when you review the results and correct misunderstandings.", "medium"),
    _q("Study Strategies", "Which behavior is an example of metacognition?",
       ["Memorizing every word of a textbook", "Judging what you know and don't know, then adjusting your study plan", "Studying longer whenever you feel anxious", "Avoiding all feedback on your work"], 1,
       "Metacognition is 'thinking about thinking' — monitoring your understanding and regulating your learning accordingly.", "medium"),
    _q("Study Strategies", "The Feynman technique asks you to…",
       ["Explain a concept simply as if teaching someone else, and revisit gaps", "Memorize facts by repeating them in a mirror", "Read as quickly as possible without stopping", "Study only diagrams and skip explanations"], 0,
       "Explaining in plain language exposes gaps in understanding and encourages elaboration.", "easy"),
    _q("Study Strategies", "Why can re-reading feel effective even when it is inefficient?",
       ["It creates a feeling of familiarity that is easily mistaken for real recall", "It permanently prevents forgetting", "It takes more effort than retrieval practice", "It increases the number of retrieval cues without effort"], 0,
       "Fluency from rereading can inflate confidence; genuine learning is better revealed by retrieving information without looking.", "medium"),
    _q("Study Strategies", "What is a 'desirable difficulty'?",
       ["A challenge that slows immediate performance but improves long-term retention", "Any obstacle that makes studying frustrating", "A study task that guarantees a high score immediately", "A technique that removes all effort from learning"], 0,
       "Desirable difficulties, such as spacing and retrieval, make practice feel harder now but often produce more durable learning.", "hard"),
    _q("Study Strategies", "Which plan best supports learning a new formula?",
       ["Read it once and highlight it", "Practice retrieving and applying it across spaced sessions with varied problems", "Copy it ten times in one sitting", "Watch a video about it once without practicing"], 1,
       "Retrieval, application, spacing, and variation all help turn a formula into flexible knowledge.", "easy"),

    # --------------------------------------------------------- Spaced Repetition
    _q("Spaced Repetition", "In a spaced repetition system, what typically happens when you answer a review item incorrectly?",
       ["The interval is lengthened so you see it less often", "The interval is shortened or reset so you see it again soon", "The item is deleted permanently", "Nothing changes until the next exam"], 1,
       "An incorrect answer is a sign the memory is not yet durable, so the item is scheduled sooner.", "easy"),
    _q("Spaced Repetition", "In the SM-2 algorithm, what does the 'ease factor' influence?",
       ["How quickly review intervals grow after successful reviews", "How many questions appear on a quiz", "The font size of flashcards", "Whether a question is multiple choice or open-ended"], 0,
       "A higher ease factor multiplies intervals more aggressively; a lower one keeps reviews closer together.", "medium"),
    _q("Spaced Repetition", "Why does expanding the interval between reviews help?",
       ["It makes each review easier and faster every time", "Each successful retrieval at a longer delay strengthens retention while saving study time", "It removes the need to review ever again", "It prevents you from forgetting anything within a day"], 1,
       "Spacing reviews at growing intervals takes advantage of the spacing effect: recall stays strong with less total review time.", "medium"),
    _q("Spaced Repetition", "Which pattern best describes an expanding spaced-review schedule?",
       ["Every day, then every hour", "1 day, then 3 days, then about a week, then several weeks", "Every 10 minutes for a month", "Once a year, every year"], 1,
       "Intervals grow as you keep answering correctly: a common sequence is 1 day, 3 days, then multiplying by an ease factor (roughly a week, then weeks to months).", "easy"),
    _q("Spaced Repetition", "Why is retrieval practice central to spaced-repetition apps?",
       ["Looking at the answer strengthens memory more than recalling it", "The act of recalling information strengthens memory more than restudying it does", "It makes questions easier over time", "It removes the need for feedback"], 1,
       "Trying to recall — even with some difficulty — strengthens the memory trace more than passively reviewing the answer.", "medium"),
    _q("Spaced Repetition", "What is a 'lapse' in spaced repetition?",
       ["A gap between two study sessions", "Answering a scheduled review item incorrectly", "A newly added flashcard", "A question that has been mastered"], 1,
       "A lapse (or 'again') is a failed review; most algorithms shorten the next interval and may reduce the ease factor.", "medium"),
    _q("Spaced Repetition", "What is a sensible response when reviews pile up?",
       ["Ignore the app until the backlog disappears", "Prioritize due items and keep sessions manageable instead of adding many new ones", "Delete all cards and start over", "Review only the easiest cards"], 1,
       "Clearing a backlog works best by focusing on due items and limiting new material so the habit stays sustainable.", "easy"),
    _q("Spaced Repetition", "Spaced repetition tends to work best when combined with…",
       ["passive rereading and highlighting", "active retrieval and elaboration", "cramming everything in one night", "studying without ever testing yourself"], 1,
       "Spacing organizes *when* you review; retrieval and elaboration improve *how* you review, and the two reinforce each other.", "medium"),
]


WORD_SETS: list[dict[str, Any]] = [
    {"difficulty": "easy", "theme": "Kitchen",
     "words": ["spoon", "kettle", "apron", "ladle", "platter"],
     "distractors": ["whisk", "grater", "colander", "saucer", "teapot"]},
    {"difficulty": "easy", "theme": "Weather",
     "words": ["breeze", "drizzle", "thunder", "frost", "rainbow"],
     "distractors": ["hail", "mist", "sunshine", "cloud", "lightning"]},
    {"difficulty": "easy", "theme": "Garden",
     "words": ["trowel", "petal", "seedling", "hedge", "trellis"],
     "distractors": ["compost", "sprout", "rake", "blossom", "greenhouse"]},
    {"difficulty": "easy", "theme": "Stationery",
     "words": ["pencil", "eraser", "ruler", "notebook", "stapler"],
     "distractors": ["binder", "highlighter", "envelope", "marker", "clipboard"]},
    {"difficulty": "medium", "theme": "Ocean",
     "words": ["coral", "dolphin", "tide", "anchor", "jellyfish", "lagoon", "seashell"],
     "distractors": ["kelp", "harbor", "whale", "current", "pebble", "buoy", "reef"]},
    {"difficulty": "medium", "theme": "Music",
     "words": ["melody", "rhythm", "violin", "chorus", "tempo", "harmony", "piano"],
     "distractors": ["lyric", "concert", "chord", "flute", "encore", "stage", "cymbal"]},
    {"difficulty": "medium", "theme": "Travel",
     "words": ["passport", "luggage", "itinerary", "airport", "souvenir", "hostel", "compass"],
     "distractors": ["boarding pass", "platform", "currency", "suitcase", "landmark", "visa", "shuttle"]},
    {"difficulty": "medium", "theme": "Market",
     "words": ["bargain", "receipt", "vendor", "invoice", "basket", "discount", "stall"],
     "distractors": ["coupon", "cashier", "catalogue", "delivery", "purchase", "refund", "aisle"]},
    {"difficulty": "hard", "theme": "Scientific Method",
     "words": ["hypothesis", "variable", "procedure", "evidence", "observation", "experiment", "conclusion", "measurement", "analysis"],
     "distractors": ["replication", "control", "theory", "sample", "instrument", "correlation", "inference", "prototype", "peer review"]},
    {"difficulty": "hard", "theme": "Ecology",
     "words": ["biodiversity", "ecosystem", "pollination", "habitat", "predator", "photosynthesis", "wetland", "migration", "canopy"],
     "distractors": ["decomposer", "symbiosis", "watershed", "extinction", "food web", "drought", "conservation", "mutation", "adaptation"]},
    {"difficulty": "hard", "theme": "Economics",
     "words": ["inflation", "dividend", "scarcity", "tariff", "capital", "recession", "subsidy", "liquidity", "mortgage"],
     "distractors": ["surplus", "monopoly", "fiscal", "supply", "quota", "asset", "deficit", "equilibrium", "productivity"]},
    {"difficulty": "hard", "theme": "Precise Adjectives",
     "words": ["meticulous", "resilient", "ambiguous", "pragmatic", "tenacious", "eloquent", "benevolent", "obscure", "diligent"],
     "distractors": ["candid", "intricate", "vigilant", "humble", "vivid", "cautious", "brisk", "lucid", "bountiful"]},
]

# Used when no AI key is configured: generated locally as extra "patterns" for
# number memory so the UI can show what a session looks like.
SESSION_ROUNDS = {"number_memory": 5, "word_memory": 3, "pattern_memory": 5}

DISCLAIMER_TEXT = (
    "NeuroLearn AI is an educational cognitive-training app. Its exercises are simple "
    "interactive tasks inspired by neuroscience ideas, not clinical tests. Scores are "
    "practice metrics for these activities only and cannot diagnose any condition."
)
