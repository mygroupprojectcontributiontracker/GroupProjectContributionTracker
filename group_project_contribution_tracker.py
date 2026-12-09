"""Command-line Group Project Contribution Tracker with local JSON storage."""
import json
from pathlib import Path
from datetime import date

DATA_FILE = Path(__file__).with_name("group_project_data.json")
STATUSES = ("To do", "In progress", "Completed")


def load_data():
    if DATA_FILE.exists():
        try:
            data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
            if isinstance(data, dict) and isinstance(data.get("members"), list) and isinstance(data.get("tasks"), list):
                return data
        except (json.JSONDecodeError, OSError):
            pass
    return {"project": "Group Project", "members": [], "tasks": []}


def save_data(data):
    DATA_FILE.write_text(json.dumps(data, indent=2), encoding="utf-8")


def choose_status():
    for number, status in enumerate(STATUSES, 1):
        print(f"{number}. {status}")
    choice = input("Choose status [1]: ").strip() or "1"
    return STATUSES[int(choice) - 1] if choice in {"1", "2", "3"} else STATUSES[0]


def list_tasks(data):
    print(f"\n{data['project']} — {len(data['tasks'])} task(s)")
    if not data["tasks"]:
        print("No tasks yet.")
        return
    for index, task in enumerate(data["tasks"], 1):
        due = f" | Due: {task['due']}" if task.get("due") else ""
        assigned = f" | Assigned: {task['assignee']}" if task.get("assignee") else " | Unassigned"
        print(f"{index}. [{task['status']}] {task['title']}{assigned}{due}")
        if task.get("notes"):
            print(f"   Notes: {task['notes']}")


def main():
    data = load_data()
    while True:
        print("\n=== Group Project Contribution Tracker ===")
        print("1. View tasks\n2. Add team member\n3. Add task\n4. Update task status\n5. Remove task\n6. Rename project\n0. Save and exit")
        choice = input("Select an option: ").strip()
        if choice == "1":
            list_tasks(data)
        elif choice == "2":
            name = input("Member name: ").strip()
            if name and name.casefold() not in {member.casefold() for member in data["members"]}:
                data["members"].append(name)
                save_data(data)
                print(f"Added {name}.")
            else:
                print("Enter a name that is not already listed.")
        elif choice == "3":
            title = input("Task name: ").strip()
            if not title:
                print("Task name cannot be blank.")
                continue
            assignee = input(f"Assigned to ({', '.join(data['members']) or 'leave blank'}): ").strip()
            due = input("Due date (YYYY-MM-DD, optional): ").strip()
            if due:
                try:
                    date.fromisoformat(due)
                except ValueError:
                    print("Invalid date; task not added.")
                    continue
            notes = input("Notes (optional): ").strip()
            data["tasks"].append({"title": title, "assignee": assignee, "due": due, "status": STATUSES[0], "notes": notes})
            save_data(data)
            print("Task added.")
        elif choice == "4":
            list_tasks(data)
            if data["tasks"]:
                try:
                    index = int(input("Task number: ")) - 1
                    if index not in range(len(data["tasks"])):
                        raise ValueError
                    data["tasks"][index]["status"] = choose_status()
                    save_data(data)
                    print("Status updated.")
                except ValueError:
                    print("Enter a valid task number.")
        elif choice == "5":
            list_tasks(data)
            if data["tasks"]:
                try:
                    index = int(input("Task number to remove: ")) - 1
                    if index not in range(len(data["tasks"])):
                        raise ValueError
                    removed = data["tasks"].pop(index)
                    save_data(data)
                    print(f"Removed {removed['title']}.")
                except ValueError:
                    print("Enter a valid task number.")
        elif choice == "6":
            name = input("Project name: ").strip()
            if name:
                data["project"] = name
                save_data(data)
                print("Project renamed.")
        elif choice == "0":
            save_data(data)
            print(f"Saved to {DATA_FILE}")
            break
        else:
            print("Choose one of the listed options.")


if __name__ == "__main__":
    main()
