# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Leonel Maken
"""L'atelier de Léo : il apprend de TES exemples, puis fabrique un nouveau cerveau.

Ce fichier est lancé par le carnet « entrainer-leo.ipynb » (Google Colab, gratuit).
Tout se passe dans l'ordre :
  1. lire les exemples que tu as acceptés (un par ligne) et écarter ceux qui sont abîmés ;
  2. en mettre 1 sur 10 de côté : Léo ne les voit pas, ils servent à vérifier qu'il a compris ;
  3. entraîner doucement (petit pas, peu de tours) le cerveau de départ ;
  4. vérifier que ses réponses ont changé et ne sont pas vides ;
  5. fabriquer le fichier final, et vérifier que ce qu'il a appris est bien DEDANS.
Seuls tes exemples sont utilisés : aucune donnée d'une autre source n'est ajoutée.

Pour les développeurs :
  python entrainer.py exemples.jsonl --sortie dossier
  LEO_ESSAI=1   petit cerveau et quelques pas seulement, sans carte graphique (tests automatiques).
                C'est le MÊME chemin que dans Colab (Unsloth, même format, même export) ; seuls changent
                le cerveau de départ, le nombre de pas, leur taille, et la compression 4 bits (éteinte).
  LEO_BASE=…    un autre cerveau de départ (nom ou dossier).
En haut du fichier, rien de lourd n'est chargé : lire et vérifier les exemples marche partout.
Outils : Unsloth (licence Apache-2.0). Cerveau de départ : Qwen3-4B-Instruct-2507 (licence Apache-2.0).
"""
import argparse
import datetime
import json
import math
import os
import random
import shutil
import subprocess
import sys

ESSAI = os.environ.get("LEO_ESSAI") == "1"
BASE = os.environ.get("LEO_BASE") or ("Qwen/Qwen3-0.6B" if ESSAI else "unsloth/Qwen3-4B-Instruct-2507")
MINIMUM = 20          # moins que ça : Léo apprendrait par cœur au lieu de comprendre
MISE_DE_COTE = 0.10   # part des exemples gardés pour la vérification
LONGUEUR = 2048       # longueur maximale d'un exemple (en morceaux de mots)
GRAINE = 3407         # le même tirage au sort à chaque fois
RANG = 16             # taille de la partie qui apprend


class Arret(Exception):
    """Un arrêt expliqué simplement. Dans le carnet, seule la phrase s'affiche (pas de texte rouge incompréhensible)."""

    def _render_traceback_(self, *_args, **_options):
        return ["", "ARRÊT : " + str(self), ""]


def dire(texte):
    print("\n>>> " + texte, flush=True)


# ---------------------------------------------------------------- 1. lire les exemples

def exemple_propre(objet):
    """Rend [{role, content}, …] si l'exemple est bon (question, réponse, question, réponse…), sinon None."""
    messages = objet.get("messages") if isinstance(objet, dict) else None
    if not isinstance(messages, list) or not messages:
        return None
    propres = []
    for m in messages:
        if not isinstance(m, dict) or not isinstance(m.get("content"), str) or not m["content"].strip():
            return None
        propres.append({"role": m.get("role"), "content": m["content"].strip()})
    echanges = propres[1:] if propres[0]["role"] == "system" else propres
    if not echanges or len(echanges) % 2:
        return None
    if any(m["role"] != ("user", "assistant")[i % 2] for i, m in enumerate(echanges)):
        return None
    return propres


def assez(nombre):
    if nombre < MINIMUM:
        raise Arret(
            f"il y a {nombre} bon(s) exemple(s), et il en faut au moins {MINIMUM} pour que Léo comprenne vraiment. "
            "Ce n'est pas grave : continue à lui dire ce qui est bien ou pas bien, accepte d'autres exemples dans Léo, "
            "puis reviens ici avec le nouveau fichier.")


def lire_exemples(chemin):
    """Lit le fichier préparé par Léo. Une ligne abîmée ou en double est écartée, elle n'arrête rien."""
    try:
        with open(chemin, encoding="utf-8-sig") as f:
            lignes = [l for l in f.read().split("\n") if l.strip()]
    except (OSError, UnicodeDecodeError):
        raise Arret("je n'arrive pas à lire ce fichier. Choisis celui que Léo a mis dans tes Téléchargements.") from None
    exemples, vus, abimes, doubles = [], set(), 0, 0
    for ligne in lignes:
        try:
            propre = exemple_propre(json.loads(ligne))
        except ValueError:
            propre = None
        if not propre:
            abimes += 1
            continue
        cle = json.dumps(propre, ensure_ascii=False)
        if cle in vus:
            doubles += 1
            continue
        vus.add(cle)
        exemples.append(propre)
    if lignes and not exemples:
        raise Arret("ce fichier ne contient aucun exemple de Léo. Choisis celui que Léo a mis dans tes Téléchargements.")
    dire(f"J'ai lu {len(exemples)} bon(s) exemple(s)."
         + (f" {abimes} illisible(s), écarté(s)." if abimes else "")
         + (f" {doubles} en double, écarté(s)." if doubles else ""))
    assez(len(exemples))
    return exemples


def couper(exemples):
    """Met 1 exemple sur 10 de côté (au moins 2). Rend (pour apprendre, pour vérifier)."""
    melange = list(exemples)
    random.Random(GRAINE).shuffle(melange)
    n = max(2, round(len(melange) * MISE_DE_COTE))
    return melange[n:], melange[:n]


# ---------------------------------------------------------------- 2. la machine

def verifier_machine():
    """La carte graphique prêtée par Google est-elle allumée ? (inutile en essai)"""
    if ESSAI:
        return
    try:
        r = subprocess.run(["nvidia-smi", "-L"], capture_output=True, text=True, timeout=60)
        if r.returncode == 0 and "GPU" in r.stdout:
            dire("L'ordinateur de Google est prêt.")
            return
    except (OSError, subprocess.SubprocessError):
        pass
    raise Arret(
        "l'ordinateur prêté par Google n'est pas dans le bon mode. En haut de la page : menu « Exécution », "
        "puis « Modifier le type d'exécution », choisis « GPU T4 », puis « Enregistrer ». "
        "Ensuite : menu « Exécution », puis « Tout exécuter ». "
        "Si Google dit qu'il n'y en a plus de libre, reviens demain : c'est gratuit et ton fichier ne bouge pas.")


# ---------------------------------------------------------------- 3. apprendre

def repondre(modele, tokenizer, questions):
    """Les réponses du cerveau, sans hasard : la même question donne toujours la même réponse."""
    import torch
    from unsloth import FastLanguageModel
    FastLanguageModel.for_inference(modele)
    reponses = []
    for messages in questions:
        entree = tokenizer.apply_chat_template(
            messages, add_generation_prompt=True, tokenize=True, return_tensors="pt", return_dict=True).to(modele.device)
        with torch.inference_mode():
            sortie = modele.generate(input_ids=entree["input_ids"], attention_mask=entree["attention_mask"],
                                     max_new_tokens=24 if ESSAI else 120, do_sample=False,
                                     temperature=None, top_p=None, top_k=None, pad_token_id=tokenizer.pad_token_id)
        reponses.append(tokenizer.decode(sortie[0][entree["input_ids"].shape[1]:], skip_special_tokens=True).strip())
    FastLanguageModel.for_training(modele)
    return reponses


def comparer_reponses(avant, apres):
    """Refuse un cerveau muet, ou un cerveau qui n'a pas bougé. Rend le nombre de réponses différentes."""
    if not apres or sum(1 for r in apres if not r) * 2 > len(apres):
        raise Arret("le nouveau cerveau reste muet : je ne fabrique pas de fichier. Ton Léo n'a pas changé. "
                    "Relance « Tout exécuter » ; si ça recommence, ajoute des exemples plus variés.")
    changees = sum(1 for a, b in zip(avant, apres) if a != b)
    if not changees:
        raise Arret("le nouveau cerveau répond exactement comme l'ancien : il n'a rien retenu. "
                    "Ajoute des exemples dans Léo, puis reviens.")
    return changees


def apprendre(exemples, base=BASE):
    """Entraîne le cerveau. Rend (modele, tokenizer, bilan)."""
    from unsloth import FastLanguageModel  # toujours en premier : il accélère les autres
    from unsloth.chat_templates import get_chat_template, train_on_responses_only
    from datasets import Dataset
    from trl import SFTConfig, SFTTrainer

    dire("Je prépare le cerveau de départ (quelques minutes)…")
    modele, tokenizer = FastLanguageModel.from_pretrained(
        model_name=base, max_seq_length=LONGUEUR, load_in_4bit=not ESSAI)
    tokenizer = get_chat_template(tokenizer, chat_template="qwen3-instruct")
    modele = FastLanguageModel.get_peft_model(
        modele, r=RANG, lora_alpha=RANG, lora_dropout=0, bias="none", random_state=GRAINE,
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
        use_gradient_checkpointing=False if ESSAI else "unsloth")

    # Un exemple trop long serait coupé au milieu de la réponse : on l'écarte plutôt que d'apprendre une phrase cassée.
    en_texte = lambda ex: tokenizer.apply_chat_template(ex, tokenize=False, add_generation_prompt=False)
    gardes = [ex for ex in exemples if len(tokenizer(en_texte(ex))["input_ids"]) <= LONGUEUR]
    if len(gardes) < len(exemples):
        dire(f"{len(exemples) - len(gardes)} exemple(s) trop long(s), écarté(s).")
        assez(len(gardes))
    a_apprendre, a_verifier = couper(gardes)
    dire(f"{len(a_apprendre)} exemples pour apprendre, {len(a_verifier)} mis de côté pour vérifier.")

    reglages = SFTConfig(
        dataset_text_field="text", max_length=LONGUEUR, dataset_num_proc=1,
        per_device_train_batch_size=2, gradient_accumulation_steps=2, per_device_eval_batch_size=1,
        num_train_epochs=3, max_steps=12 if ESSAI else -1,
        # petit pas : trop fort, Léo oublierait ce qu'il sait déjà. En essai, pas plus grand : 12 pas doivent se voir.
        learning_rate=1e-3 if ESSAI else 1e-4,
        warmup_steps=2, lr_scheduler_type="linear", optim="adamw_torch" if ESSAI else "adamw_8bit",
        weight_decay=0.01, logging_steps=1, save_strategy="no", eval_strategy="no", seed=GRAINE,
        report_to="none", output_dir="leo-travail")
    entraineur = SFTTrainer(
        model=modele, processing_class=tokenizer, args=reglages,
        train_dataset=Dataset.from_list([{"text": en_texte(ex)} for ex in a_apprendre]),
        eval_dataset=Dataset.from_list([{"text": en_texte(ex)} for ex in a_verifier]))
    # Léo apprend à écrire les RÉPONSES, pas à imiter tes questions.
    entraineur = train_on_responses_only(
        entraineur, instruction_part="<|im_start|>user\n", response_part="<|im_start|>assistant\n")

    # Les mêmes questions avant et après : celles mises de côté, plus quelques-unes apprises.
    questions = [ex[:-1] for ex in a_verifier[:5] + a_apprendre[:5]]
    avant = repondre(modele, tokenizer, questions)   # rien n'est encore appris : c'est le cerveau de départ
    ecart_avant = entraineur.evaluate().get("eval_loss", math.nan)
    dire("Léo apprend… Laisse cette page ouverte.")
    entraineur.train()
    ecart_apres = entraineur.evaluate().get("eval_loss", math.nan)
    if not math.isfinite(ecart_apres):
        raise Arret("l'apprentissage s'est mal passé : je ne fabrique pas de fichier. Ton Léo n'a pas changé. "
                    "Relance « Tout exécuter ».")
    apres = repondre(modele, tokenizer, questions)
    changees = comparer_reponses(avant, apres)
    dire(f"Léo répond autrement à {changees} question(s) sur {len(questions)}.")
    for q, a, b in list(zip(questions, avant, apres))[:3]:
        print(f"\n  Question : {q[-1]['content'][:200]}\n  Avant    : {a[:200]}\n  Après    : {b[:200]}")
    if ecart_apres < ecart_avant:
        dire(f"Sur les exemples qu'il n'avait jamais vus, il se rapproche de tes réponses (écart {ecart_avant:.2f} → {ecart_apres:.2f}).")
    else:
        dire(f"Attention : sur les exemples jamais vus, il ne fait pas mieux (écart {ecart_avant:.2f} → {ecart_apres:.2f}). "
             "Ce n'est pas grave : Léo lui fera passer un examen sur ton ordinateur et ne le gardera que s'il est meilleur.")
    return modele, tokenizer, {"changees": changees, "questions": len(questions), "ecart_avant": ecart_avant, "ecart_apres": ecart_apres}


# ---------------------------------------------------------------- 4. fabriquer le fichier

# Le nom d'une même partie du cerveau, pendant l'apprentissage et dans le fichier final.
PARTIES = {"self_attn.q_proj": "attn_q", "self_attn.o_proj": "attn_output", "mlp.up_proj": "ffn_up", "mlp.down_proj": "ffn_down"}


def relever_ce_qui_est_appris(modele):
    """Pour quelques parties du cerveau : leur état de départ et le changement appris. Sert à contrôler le fichier final."""
    import torch
    couches = modele.config.num_hidden_layers
    releves = []
    for nom, module in modele.named_modules():
        if not hasattr(module, "get_delta_weight") or not hasattr(module, "base_layer"):
            continue
        for numero in sorted({0, couches // 2, couches - 1}):
            for partie, nom_final in PARTIES.items():
                if not nom.endswith(f"layers.{numero}.{partie}"):
                    continue
                poids = module.base_layer.weight
                if getattr(poids, "quant_state", None) is not None:  # rangé en 4 bits : on le déplie
                    import bitsandbytes as bnb
                    depart = bnb.functional.dequantize_4bit(poids.data, poids.quant_state)
                else:
                    depart = poids.data
                with torch.no_grad():
                    change = module.get_delta_weight("default")
                releves.append((f"blk.{numero}.{nom_final}.weight",
                                depart.detach().float().cpu().numpy(), change.detach().float().cpu().numpy()))
    return releves


def part_apprise(fichier, releves):
    """Mesure, dans le fichier final, la part de ce qui a été appris : 1 = tout y est, 0 = c'est l'ancien cerveau."""
    import numpy as np
    from gguf import GGUFReader
    from gguf.quants import dequantize
    lecteur = GGUFReader(fichier)
    if "tokenizer.chat_template" not in lecteur.fields:
        raise Arret("le fichier fabriqué est incomplet. Relance « Tout exécuter ».")
    tenseurs = {t.name: t for t in lecteur.tensors}
    haut = bas = 0.0
    for nom, depart, change in releves:
        t = tenseurs[nom]
        final = dequantize(t.data, t.tensor_type).reshape(depart.shape).astype(np.float64)
        haut += float(((final - depart) * change).sum())
        bas += float((change.astype(np.float64) ** 2).sum())
    if not bas:
        raise ValueError("aucun changement relevé")
    return haut / bas


def fabriquer(modele, tokenizer, sortie):
    """Écrit le fichier final (tout-en-un, déjà compressé), le contrôle et rend son chemin."""
    dire("Je fabrique le nouveau cerveau (10 à 20 minutes). Laisse cette page ouverte.")
    releves = relever_ce_qui_est_appris(modele)
    travail = os.path.join(sortie, "leo-fabrication")
    # Dans la même séance que l'apprentissage : rechargé plus tard, l'outil pourrait ressortir l'ancien cerveau.
    modele.save_pretrained_gguf(travail, tokenizer, quantization_method="q4_k_m")
    trouves = [os.path.join(d, f) for racine in (travail, travail + "_gguf") for d, _, fs in os.walk(racine)
               for f in fs if f.lower().endswith(".gguf") and "q4_k_m" in f.lower()]
    if not trouves:
        raise Arret("le fichier final n'a pas pu être fabriqué. Relance « Tout exécuter ».")
    fichier = max(trouves, key=os.path.getmtime)
    try:
        part = part_apprise(fichier, releves)
    except Arret:
        raise
    except Exception as e:  # le contrôle lui-même a calé : l'examen de Léo, sur le PC, tranchera
        part = None
        dire(f"Je n'ai pas pu contrôler le fichier ici ({type(e).__name__} : {e}). Léo le vérifiera sur ton ordinateur.")
        if ESSAI:
            raise
    if part is not None:
        dire(f"Contrôle : {part * 100:.0f} % de ce que Léo a appris est dans le fichier.")
        if part < 0.5:
            raise Arret("le fichier fabriqué ne contient pas ce que Léo a appris. Je ne te le donne pas. Relance « Tout exécuter ».")
    final = os.path.join(sortie, f"leo-cerveau-{datetime.date.today().isoformat()}.gguf")
    shutil.move(fichier, final)
    for racine in (travail, travail + "_gguf"):
        shutil.rmtree(racine, ignore_errors=True)
    dire(f"C'est prêt : {os.path.basename(final)} ({os.path.getsize(final) / 1e9:.1f} Go).")
    return final


def tout_faire(chemin, sortie="."):
    exemples = lire_exemples(chemin)
    verifier_machine()
    try:
        import unsloth  # noqa: F401
    except ImportError as e:
        raise Arret(f"les outils ne se sont pas bien installés ({e}). Menu « Exécution », puis « Redémarrer la session et tout exécuter ».") from None
    os.makedirs(sortie, exist_ok=True)
    modele, tokenizer, _bilan = apprendre(exemples)
    return fabriquer(modele, tokenizer, sortie)


if __name__ == "__main__":
    lecteur = argparse.ArgumentParser(description="Entraîne Léo avec tes exemples.")
    lecteur.add_argument("exemples")
    lecteur.add_argument("--sortie", default=".")
    options = lecteur.parse_args()
    try:
        print(tout_faire(options.exemples, options.sortie))
    except Arret as arret:
        print("ARRÊT : " + str(arret), file=sys.stderr)
        sys.exit(2)
