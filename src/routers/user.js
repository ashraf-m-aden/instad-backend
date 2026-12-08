const express = require("express");
const router = new express.Router();
const User = require("../models/user");
const auth = require("../middleware/auth");

router.post("/user", async (req, res) => {
  // nouvel utilisateur
  delete req.body.user._id; // deleteOne the object _id from  the request body and dont forget email is necessary
  const user = new User(req.body.user);
  try {
    await user.save();
    return res.status(200).send(user);
  } catch (error) {
    console.log(error)
    res.status(400).send(error);
  }
});

router.patch("/user", auth, async (req, res) => {
  // modifier un utilisateur
  let user = await User.findById(req.body.user._id);
  if (!user) {
    return res.status(404).send("Les données sont introuvables");
  }
  if (!req.body.user.password) {
    // on ne touche pas au mot de passe si le champ est vide
    delete req.body.user.password;
  }
  try {
    await Object.assign(user, req.body.user);
    await user.save();
    return res.send(user);
  } catch (error) {
    res.status(500).send(error);
  }
});
router.patch("/user/mdp/:id", auth, async (req, res) => {
  // modifier le mot de passe d'un utilisateur
  let user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).send("Les données sont introuvables");
  }
  try {
    user.password = req.body.password;
    await user.save();
    return res.send(user);
  } catch (error) {
    res.status(500).send(error);
  }
});

// Vrai si l'utilisateur porte le role administrateur. Les roles sont saisis
// cote admin (enum `roles` du frontend, valeur "Admin") : on compare sans
// tenir compte de la casse pour ne pas dependre de cette orthographe.
const estAdmin = (user) =>
  (user?.roles || []).some((role) => String(role).toLowerCase() === "admin");

// Suppression definitive d'un compte. Cette route basculait auparavant
// `enabled` malgre son verbe DELETE ; la (des)activation passe desormais par
// PATCH /user { enabled }, qui conserve le compte et son historique.
router.delete("/user/:id", auth, async (req, res) => {
  if (!estAdmin(req.user)) {
    return res
      .status(403)
      .send("Seul un administrateur peut supprimer un compte");
  }
  if (req.params.id === req.user._id.toString()) {
    // Se supprimer soi-meme deconnecte l'admin au milieu de l'operation.
    return res
      .status(400)
      .send("Vous ne pouvez pas supprimer votre propre compte");
  }

  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).send("Les données sont introuvables");
    }

    if (estAdmin(user)) {
      // Supprimer le dernier administrateur rendrait l'administration
      // inaccessible : plus personne ne pourrait creer de compte ensuite.
      const admins = await User.countDocuments({
        roles: { $regex: "^admin$", $options: "i" },
      });
      if (admins <= 1) {
        return res
          .status(400)
          .send("Impossible de supprimer le dernier administrateur");
      }
    }

    await user.deleteOne();
    // Les jetons disparaissent avec le document : les sessions ouvertes de ce
    // compte tombent en 401 au prochain appel (cf. middleware/auth).
    return res.status(200).send(user);
  } catch (error) {
    res
      .status(500)
      .send(
        "Une erreur est survenue lors de la suppression veuillez réessayer."
      );
  }
});



//////////////////////////////////////////////////////////////////////////////////////////////////////////////
///////////////////////////////////////////////////////////////////////////////////////////////////////////////////
//////////////////////////////////////////////////////////////////////////////////////////////////////////////

router.get("/user/:id", auth, async (req, res) => {
  // get one user
  try {
    let user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).send("Utilisateur inexistant");
    }
    res.status(200).send(user);
  } catch (error) {
    res.status(500).send(error);
  }
});

router.get("/user/isConnected/me", auth, async (req, res) => {
  // get one user
  try {
    if (!req.user) {
      return res.status(404);
    }
    res.status(200).send(req.user);
  } catch (error) {
    console.log(error);
    res.status(500).send(error);
  }
});

router.get("/users", auth, async (req, res) => {
  // get All user
  try {
    const users = await User.find({});
    if (!users) {
      res.status(200).send([]);
    }
    res.status(200).send(users);
  } catch (error) {
    res.status(500).send(error);
  }
});




///////////////////////////////////


router.post("/user/logout", auth, async (req, res) => {
  try {
    req.user.tokens = await req.user.tokens.filter((token) => {
      return token.token !== req.token;
    });
    await req.user.save();
    res.send();
  } catch (error) {
    res.status(404).send(error);
  }
});

router.post("/user/login", async (req, res) => {
  // login
  try {
    let user = await User.findByCredentials(req.body.email, req.body.password);
    const token = await user.generateToken();

    return res.status(201).send({ user, token });
  } catch (e) {
    res.status(404).send("Utilisateur inexistant");
  }
});
module.exports = router;
