# Import a project from GitHub

In **Add project**, choose **From GitHub** and paste a repository URL or
`owner/repository`. HTTPS repository URLs and `git@github.com:owner/repository.git`
are supported. Branch/file URLs and URLs containing credentials are rejected.

Git and GitHub CLI (`gh`) must be available to Boatyard. Authenticate with
`gh auth login` first. Import uses the CLI's active github.com account; it does
not add an OAuth flow or store credentials in Boatyard. Import remains available
when the GitHub widgets plugin is disabled.

Select **Analyze repository** to inspect the repository before any local writes.
The result shows the signed-in account, repository facts, unknown facts, analysis
limitations and the rule that suggested the destination. The destination remains
editable. Configure an existing **Projects base path** before cloning; the clone
must be a new directory inside that tree.

## Destination rules

In **Global settings → Projects → GitHub import destinations**, add directories
and select criteria. All criteria checked in a rule must match (AND). The first
enabled matching rule wins. Drag the handle or use **Move up** / **Move down** to
change priority. A rule without criteria is an unconditional fallback. Unknown
facts do not satisfy criteria. If no rule matches, select a destination manually.

Directory names are configuration values, independent of matching logic. New
configurations start with these editable rules:

| Directory | Criterion |
| --- | --- |
| `own` | Initiated by me |
| `contrib` | I contributed |
| `thirdparty` | No contribution detected |

Existing configurations without the setting receive the same initial rules.
Removing all rules preserves an empty list. Saving rules never creates folders.
The selected directory and repository name are appended to Projects base path.
For example, a `personal/private` rule produces
`/workspace/projects/personal/private/example` for a repository named `example`.

Available criteria:

- **Owned by me** compares the repository owner's account ID with the active
  GitHub account. A fork in your account can satisfy this criterion.
- **Initiated by me** checks the oldest commit returned from the default branch's
  history, requiring a root commit and an associated GitHub author account. This
  is a history-based indication of origin, not legal ownership or proof of who
  created the GitHub repository. Multiple imported histories, rewritten history
  and unlinked author emails can prevent a reliable conclusion.
- **I contributed** and **No contribution detected** check commits attributed to
  the active account in the default branch's reachable history. These do not
  include unmerged branches, reviews, issues or unmerged pull requests.
- **Other contributors detected** uses GitHub's contributor list, excluding
  accounts identified as bots. Anonymous authors can leave this fact unknown.
- **Private** / **Public** use repository visibility.
- **Fork** / **Not a fork** use repository metadata.

Contributor data is cached by GitHub and author-to-account association may be
incomplete. Contributor inspection is capped at 500 entries. Failed checks remain
unknown; they are never interpreted as an absence of contributions. With the
initial rule order, a project initiated by you stays in `own` even when other
people contribute.

## Clone and finish creation

**Clone repository** starts `gh repo clone` with a full clone and Git progress.
Boatyard displays progress and offers **Cancel clone**. Switching away from the
import view or closing its window also cancels the running clone. The operation
has a ten-minute time limit and disables interactive credential prompts.

Existing destinations, including empty folders, are refused. Registered source
paths and paths escaping the projects tree through symlinks are refused. A newly
reserved empty destination prevents concurrent imports from sharing a target.
Filesystem checks are not an OS-level sandbox against concurrent external writers.

After cloning, Boatyard pre-fills the existing project form with the repository
name, source directory, Git URLs and default branch. Review the details, configure
integrations such as TwiCC as usual, then select a layout and add the project.
Import does not install dependencies, execute setup scripts or start workloads.

A failed/cancelled clone may leave partial files. Boatyard keeps them and reports
this explicitly. It also keeps a completed clone if you cancel project creation
or later configuration fails. Inspect the folder before retrying; either choose
a new destination or add a completed clone through **Local folder**.
